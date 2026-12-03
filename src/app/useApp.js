import { useCallback, useEffect, useMemo, useState } from 'react';
import { compileMandate } from './compile.js';
import { connect as walletConnect, signText, usdcBalance } from './wallet.js';

const KEY = 'mx-app-v1';
const read = () => { try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const write = (v) => { try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } };

export const STEPS = [
  ['connect', 'Connect wallet'],
  ['eligibility', 'Confirm eligibility'],
  ['account', 'Create smart account'],
  ['fund', 'Fund account'],
  ['mandate', 'Write your mandate'],
];
/** What a complete mandate must say: how much one stock can be, and when the owner must be asked. */
export function missingRules(c) {
  if (!c) return [];
  const mi = c.mandateInput || {};
  const out = [];
  if (!mi.maxPositionPct) out.push({ key: 'cap', add: 'No single stock above 20%.' });
  if (!mi.approvalAboveUsd) out.push({ key: 'ask', add: 'Ask me before any trade above $500.' });
  return out;
}

/** Plain words for the state of the agent. Returns [title, text]. */
export function agentText(a) {
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m + ' min ago'; };
  switch (a.state) {
    case 'online': return ['Your agent is running', `${a.paperMode ? 'Paper mode. ' : ''}Last check ${ago(a.at)}.`];
    case 'stale': return ['Your agent has stopped', `Last seen ${ago(a.at)}. Start it again on your computer.`];
    case 'none': return ['Your agent is not running yet', 'Nothing has reported here. Start your agent on your computer and its decisions show up here.'];
    case 'storage': return ['Your agent cannot report yet', "The site's storage is not connected, so nothing your agent does can show up here."];
    case 'unreachable': return ['Cannot reach the site', 'Check your connection.'];
    default: return ['Checking your agent…', ''];
  }
}

export const CHIPS = ['Allowlist', 'Position cap', 'Corp action', 'Staleness', 'Deviation', 'Liquidity', 'Mandate', 'Region', 'Halt'];

/** All the app's state and actions, shared by the desktop and phone layouts. */
export function useApp({ stocks, st }) {
  const [saved, setSaved] = useState(read);
  const [session, setSession] = useState(null);
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [balance, setBalance] = useState(null);
  const [signed, setSigned] = useState({});
  const [agent, setAgent] = useState({ state: 'checking' });

  const patch = useCallback((p) => setSaved((s) => { const n = { ...s, ...p }; write(n); return n; }), []);

  const live = st && !st.empty ? st : null;
  const paper = Boolean(live && live.paperMode);
  const agentAddress = live?.agentAddress ?? null;

  const done = [Boolean(saved.address), Boolean(saved.eligible), Boolean(saved.accountDone), Boolean(saved.fundDone), Boolean(saved.mandate)];
  const firstOpen = done.indexOf(false);
  const stepId = firstOpen === -1 ? 'home' : STEPS[firstOpen][0];
  const allowed = (id) => id === 'live' || id === 'home' || firstOpen === -1 || STEPS.findIndex((s) => s[0] === id) <= firstOpen;
  const screen = view && allowed(view) ? (view === 'home' && firstOpen !== -1 ? stepId : view) : stepId;

  const go = useCallback((id) => { setError(''); setView(id); }, []);
  const back = () => {
    const i = STEPS.findIndex((s) => s[0] === screen);
    if (i > 0) go(STEPS[i - 1][0]); else go('home');
  };

  // View-only: paste a wallet address (for a laptop that cannot open a wallet). Signing is then done on a phone.
  const useAddress = (raw) => {
    const addr = String(raw || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) { setError('That is not a wallet address. It starts with 0x and is 42 characters long.'); return false; }
    setError(''); setSession(null);
    patch({ address: addr, kind: 'watch' });
    setView(null);
    return true;
  };
  const viewOnly = saved.kind === 'watch' && !session;
  const VIEW_ONLY = 'No wallet is connected on this device, so it cannot sign. Connect your wallet here, or sign on a phone with the same wallet. This page updates by itself.';

  const connect = async (kind) => {
    setError(''); setBusy(kind);
    try {
      const s = await walletConnect(kind);
      setSession(s);
      patch({ address: s.address, kind });
      setView(null);
      return true;
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
      return false;
    } finally { setBusy(''); }
  };
  const disconnect = () => {
    setSession(null); setView(null); setError('');
    const n = {}; setSaved(n); write(n);
  };
  const setEligible = (region) => { patch({ eligible: true, region }); setView(null); };
  const finishAccount = () => { patch({ accountDone: true }); setView(null); };
  const finishFund = () => { patch({ fundDone: true }); setView(null); };
  const usePractice = () => { patch({ fundDone: true, practice: true }); setView(null); };
  const isSmart = saved.kind === 'passkey';

  const registry = useMemo(() => Object.fromEntries((stocks || []).map((s) => [s.ticker, s.address ?? s.ticker])), [stocks]);
  const ready = Object.keys(registry).length > 0;
  const compile = useCallback((text) => compileMandate(text, { registry }), [registry]);

  const confirmMandate = async (text, summary) => {
    setError(''); setBusy('sign');
    try {
      if (viewOnly) throw new Error(VIEW_ONLY);
      let s = session;
      if (!s) s = await walletConnect(saved.kind || 'browser');
      if (s.address.toLowerCase() !== String(saved.address).toLowerCase()) throw new Error('The connected wallet is not the owner wallet. Reconnect the owner wallet.');
      setSession(s);
      const at = new Date().toISOString();
      const message = `Metraxia mandate\n\n${text}\n\nOwner: ${s.address}\nSigned: ${at}`;
      const signature = await signText(s, message);
      let delivered = false;
      let problem = '';
      try {
        const r = await fetch('/api/mandate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: s.address, text, message, signature }) });
        delivered = r.ok;
        if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e2) { /* ignore */ } problem = (j.error || 'server error') + ' (' + r.status + ')'; }
      } catch (e) { problem = 'could not reach the site'; }
      patch({ mandate: { text, summary, signature, at, delivered, problem } });
      setView(null);
      return true;
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
      return false;
    } finally { setBusy(''); }
  };

  const pending = live && Array.isArray(live.pending) ? live.pending : [];
  const signApproval = async (item) => {
    setError(''); setBusy('approve');
    try {
      if (viewOnly) throw new Error(VIEW_ONLY);
      let s = session;
      if (!s) s = await walletConnect(saved.kind || 'browser');
      if (s.address.toLowerCase() !== String(saved.address).toLowerCase()) throw new Error('The connected wallet is not the owner wallet. Reconnect the owner wallet.');
      setSession(s);
      const message = `Metraxia approval\n${item.tradeHash}`;
      const signature = await signText(s, message);
      const r = await fetch('/api/approvals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: s.address, tradeHash: item.tradeHash, message, signature }) });
      if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e2) { /* ignore */ } throw new Error('Signed, but the site could not store it' + (j.error ? ': ' + j.error + ' (' + r.status + ')' : '') + '. Try again.'); }
      setSigned((m) => ({ ...m, [item.tradeHash]: Date.now() }));
      return true;
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
      return false;
    } finally { setBusy(''); }
  };

  useEffect(() => {
    if (!saved.address || saved.mandate) return undefined;
    let alive = true;
    const run = () => fetch(`/api/mandate?address=${saved.address}`).then((r) => r.json()).then((m) => {
      if (alive && m && !m.empty && m.text) patch({ mandate: { text: m.text, summary: [], signature: m.signature, at: new Date(m.receivedAt || Date.now()).toISOString(), delivered: true } });
    }).catch(() => {});
    run();
    const t = saved.kind === 'watch' ? setInterval(run, 8000) : null;
    return () => { alive = false; if (t) clearInterval(t); };
  }, [saved.address, saved.mandate, saved.kind, patch]);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const r = await fetch('/api/state', { cache: 'no-store' });
        if (!alive) return;
        if (r.status === 503) { setAgent({ state: 'storage' }); return; }
        const j = await r.json();
        if (!alive) return;
        if (!j || j.empty) { setAgent({ state: 'none' }); return; }
        const at = Number(j.updatedAt ?? j.receivedAt ?? 0);
        setAgent({ state: at && Date.now() - at < 180000 ? 'online' : 'stale', at, paperMode: Boolean(j.paperMode) });
      } catch (e) { if (alive) setAgent({ state: 'unreachable' }); }
    };
    run();
    const t = setInterval(run, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    if (!saved.address) { setBalance(null); return undefined; }
    let alive = true;
    const run = () => usdcBalance(saved.address).then((b) => { if (alive) setBalance(b); }).catch(() => { if (alive) setBalance(null); });
    run();
    const t = setInterval(run, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [saved.address]);

  return { saved, done, screen, stepId, firstOpen, go, back, busy, error, setError, connect, disconnect, setEligible, finishAccount, finishFund, compile, ready, confirmMandate, paper, agentAddress, balance, live, pending, signApproval, signed, useAddress, viewOnly, usePractice, isSmart, agent };
}

export const COUNTRIES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
export function countryList() {
  let names;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { names = null; }
  return COUNTRIES.map((c) => [c, names ? names.of(c) || c : c]).sort((a, b) => a[1].localeCompare(b[1]));
}
