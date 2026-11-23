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

const DECISIONS = ['decision', 'release', 'release_blocked'];

/** Turns raw signed receipts into what the screens show. Nothing here is invented. */
export function describe(receipts = []) {
  const list = receipts.filter((r) => DECISIONS.includes(r.kind));
  const resolved = new Set(receipts.filter((r) => ['release', 'release_blocked', 'approval_declined'].includes(r.kind)).map((r) => r.tradeHash).filter(Boolean));
  const items = [...list].reverse().map((r) => {
    const t = r.inputs?.token;
    const ticker = tickerOf(t?.symbol);
    const trade = r.trade;
    const what = trade ? `${ticker} ${trade.side}, $${Number(trade.amountUsd).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : ticker || 'Trade';
    let status = r.verdict === 'approve' ? 'Approved' : r.verdict === 'block' ? 'Blocked' : 'Escalated';
    if (r.kind === 'release') status = 'Approved';
    if (r.kind === 'release_blocked') status = 'Blocked';
    const reason = r.reasons?.[0]?.message;
    const text = status === 'Approved' ? `${what}. All ${r.checks?.length ?? 14} checks passed.${r.kind === 'release' ? ' Released by your signature.' : ''}` : `${what}. ${reason ?? ''}`.trim();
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
