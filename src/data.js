import { useEffect, useState } from 'react';

/** Polls a JSON endpoint. Returns { data, error, loading }. */
export function useJson(url, everyMs = 30000) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    const load = () => fetch(url).then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => live && setState({ data: ok ? j : null, error: ok ? null : j.error || 'error', loading: false }))
      .catch((e) => live && setState((s) => ({ data: s.data, error: String(e), loading: false })));
    load();
    const t = setInterval(load, everyMs);
    return () => { live = false; clearInterval(t); };
  }, [url, everyMs]);
  return state;
}
export const useStocks = () => useJson('/api/stocks', 30000);
export const useTape = () => useJson('/api/tape', 60000);
export const useReceipts = () => useJson('/api/receipts?limit=200', 30000);
export const useEngineState = () => useJson('/api/state', 30000);

export const tickerOf = (symbol) => String(symbol ?? '').replace(/c$/, '').toUpperCase();
export const money = (n, d = 2) => (Number.isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
export const compactUsd = (n) => (!Number.isFinite(n) ? '—' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : '$' + Math.round(n));
export const pct = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) + '%' : '—');
export function ago(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return '';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return 'Now';
  if (s < 60) return s + 's';
  if (s < 3600) return Math.round(s / 60) + 'm';
  if (s < 86400) return Math.round(s / 3600) + 'h';
  return Math.round(s / 86400) + 'd';
}

const DECISIONS = ['decision', 'release', 'release_blocked', 'execution'];

function checkLine(r) {
  const checks = Array.isArray(r.checks) ? r.checks : [];
  if (!checks.length) return 'Checks passed.';
  const passed = checks.filter((c) => c.status === 'pass').length;
  const na = checks.filter((c) => c.status === 'na').length;
  return na ? `${passed} checks passed, ${na} did not apply.` : `All ${passed} checks passed.`;
}

/** Turns raw signed receipts into what the screens show. Nothing here is invented. */
export function describe(receipts = []) {
  const list = receipts.filter((r) => DECISIONS.includes(r.kind));
  const resolved = new Set(receipts.filter((r) => ['release', 'release_blocked', 'approval_declined'].includes(r.kind)).map((r) => r.tradeHash).filter(Boolean));
  const items = [...list].reverse().map((r) => {
    const t = r.inputs?.token;
    const trade = r.trade;
    const ticker = tickerOf(t?.symbol) || tickerOf(trade?.symbol);
    const what = trade ? `${ticker} ${trade.side}, $${Number(trade.amountUsd).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ticker || 'Trade';
    let status = r.verdict === 'approve' ? 'Approved' : r.verdict === 'block' ? 'Blocked' : 'Escalated';
    if (r.kind === 'release') status = 'Approved';
    if (r.kind === 'release_blocked') status = 'Blocked';
    if (r.kind === 'execution') status = 'Swapped';
    const reason = r.reasons?.[0]?.message;
    const text = status === 'Swapped' ? `${what}. Swapped from your wallet on Base.` : status === 'Approved' ? `${what}. ${checkLine(r)}${r.kind === 'release' ? ' Released by your signature.' : ''}` : `${what}. ${reason ?? ''}`.trim();
    return { r, ticker, trade, what, status, reason, text, ts: r.ts, waiting: r.verdict === 'escalate' && r.kind === 'decision' && !resolved.has(r.tradeHash) };
  });
  const dayAgo = Date.now() - 86400000;
  const recent = items.filter((i) => (i.ts ?? 0) >= dayAgo);
  const passed = recent.filter((i) => i.status === 'Approved').length;
  const blocked = recent.filter((i) => i.status === 'Blocked').length;
  const waiting = items.filter((i) => i.waiting).length;
  const latestInputs = items.find((i) => i.r.inputs)?.r.inputs;
  return { items, total: recent.length, passed, blocked, waiting, portfolioTotalUsd: latestInputs?.portfolioTotalUsd, cashUsd: latestInputs?.cashUsd, count: receipts.length, lastHash: receipts[receipts.length - 1]?.hash };
}

// ---- the connected wallet's own agent ----
const APP_KEY = 'mx-app-v1';
const savedAddress = () => {
  try {
    const a = JSON.parse(window.localStorage.getItem(APP_KEY))?.address;
    return /^0x[0-9a-fA-F]{40}$/.test(String(a ?? '')) ? String(a).toLowerCase() : null;
  } catch (e) { return null; }
};

/** Turns the server's per-wallet agent record into the shape the screens already read. */
function adaptAgent(data) {
  const a = data?.agent;
  const receipts = Array.isArray(data?.receipts) ? data.receipts : [];
  if (!a) return { rec: { receipts }, st: { empty: true, agentInfo: { state: 'none' } } };
  const rows = Array.isArray(a.rows) ? a.rows : [];
  const fresh = a.at && Date.now() - a.at < 30 * 60 * 1000;
  const halt = data?.halt && data.halt.halted ? data.halt : null;
  const info = { state: halt ? 'halted' : a.state === 'ok' ? (fresh ? 'online' : 'stale') : a.state, at: a.at, note: a.note, offer: a.offer ?? null };
  const st = {
    paperMode: false,
    updatedAt: a.at,
    halted: Boolean(halt),
    haltedAt: halt ? halt.at : null,
    paper: a.cashUsd === undefined ? null : { cashUsd: a.cashUsd, units: Object.fromEntries(rows.filter((r) => r.units > 0).map((r) => [r.address, r.units])) },
    pending: [],
    agentAddress: null,
    offer: a.offer ?? null,
    agentInfo: info,
  };
  return { rec: { receipts }, st };
}

/**
 * The agent that belongs to the wallet connected in the app. Without a connected wallet it falls
 * back to the public state, exactly as before. With one, it asks the server to run that wallet's
 * agent (the server limits this to once a minute), then reads the result.
 */
export function useMyAgent() {
  const pubRec = useReceipts();
  const pubSt = useEngineState();
  const [address, setAddress] = useState(savedAddress);
  const [mine, setMine] = useState({ data: null, loading: true });
  useEffect(() => {
    const sync = () => setAddress(savedAddress());
    window.addEventListener('mx-saved', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('mx-saved', sync); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    if (!address) { setMine({ data: null, loading: false }); return undefined; }
    let live = true;
    setMine({ data: null, loading: true });
    const load = () => fetch(`/api/agent-status?address=${address}`, { cache: 'no-store' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, status: r.status, j })))
      .then(({ ok, status, j }) => live && setMine({ data: ok ? j : null, status, loading: false }))
      .catch(() => live && setMine((m) => ({ ...m, loading: false, offline: true })));
    const run = () => fetch(`/api/agent-run?address=${address}`, { cache: 'no-store' }).catch(() => {});
    run().finally(load);
    const t1 = setInterval(load, 20000);
    const t2 = setInterval(run, 300000);
    return () => { live = false; clearInterval(t1); clearInterval(t2); };
  }, [address]);
  if (!address) return { address: null, rec: pubRec.data, st: pubSt.data };
  if (mine.loading && !mine.data) return { address, rec: null, st: null };
  if (!mine.data) return { address, rec: null, st: { empty: true, agentInfo: { state: mine.status === 503 ? 'storage' : 'unreachable' } } };
  return { address, ...adaptAgent(mine.data) };
}
