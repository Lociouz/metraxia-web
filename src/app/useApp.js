import { useCallback, useEffect, useMemo, useState } from 'react';
import { compileMandate } from './compile.js';
import { cancelWalletConnect, connect as walletConnect, sendCalls, signText, usdcBalance, walletDisconnect, watchWalletConnectUri } from './wallet.js';

const KEY = 'mx-app-v1';
const read = () => { try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const write = (v) => { try { window.localStorage.setItem(KEY, JSON.stringify(v)); window.dispatchEvent(new Event('mx-saved')); } catch (e) { /* ignore */ } };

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
    case 'online': return ['Your agent is running', `Last check ${ago(a.at)}.${a.note ? ' ' + a.note : ''}`];
    case 'halted': return ['Trading is halted', 'Your agent proposes nothing until you resume.'];
    case 'stale': return Date.now() - a.at > 30 * 60000
      ? ['Your agent has stopped checking', `Last check ${ago(a.at)}. Nothing is suggested or traded while it is stopped, and your funds stay in your wallet. Offers expire after 15 minutes.`]
      : ['Your agent is catching up', `Last check ${ago(a.at)}. It checks again soon.`];
    case 'idle': return ['Your agent starts after setup', 'Connect your wallet and sign your mandate.'];
    case 'none': return ['Your agent is getting ready', 'It starts within a few minutes of signing your mandate.'];
    case 'unverified': return ['Sign your mandate again', a.note || 'The signature does not match this wallet.'];
    case 'mandate_error': return ['One of your rules cannot be read', a.note || 'Rewrite your rules and sign again.'];
    case 'balance_error': return ['Cannot read your wallet right now', a.note || 'Trying again soon.'];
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
  const [haltOverride, setHaltOverride] = useState(null);
  const [wcUri, setWcUri] = useState(null);
  useEffect(() => watchWalletConnectUri(setWcUri), []);
  const cancelWc = () => { cancelWalletConnect(); setWcUri(null); };

  const patch = useCallback((p) => setSaved((s) => { const n = { ...s, ...p }; write(n); return n; }), []);

  const live = st && !st.empty ? st : null;
  const paper = Boolean(live && live.paperMode);
  const agentAddress = live?.agentAddress ?? null;
  const agent = useMemo(() => {
    if (!saved.address) return { state: 'idle' };
    if (!st) return { state: 'checking' };
    return st.agentInfo ?? { state: 'idle' };
  }, [saved.address, st]);

  const done = [Boolean(saved.address), Boolean(saved.eligible), Boolean(saved.accountDone), Boolean(saved.fundDone), Boolean(saved.mandate)];
  const firstOpen = done.indexOf(false);
  const stepId = firstOpen === -1 ? 'home' : STEPS[firstOpen][0];
  const allowed = (id) => id === 'live' || id === 'home' || id === 'receipts' || id === 'settings' || id === 'search' || firstOpen === -1 || STEPS.findIndex((s) => s[0] === id) <= firstOpen;
  const screen = view && allowed(view) ? view : stepId;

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
  const VIEW_ONLY = 'Connect your wallet to sign this.';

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
    if (saved.kind === 'walletconnect' || saved.kind === 'appkit') walletDisconnect();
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

  // ---- the kill switch: halt or resume, signed by the owner wallet ----
  const liveHalted = Boolean(live && live.halted);
  useEffect(() => { if (haltOverride && liveHalted === haltOverride.halted) setHaltOverride(null); }, [liveHalted, haltOverride]);
  const halted = haltOverride ? haltOverride.halted : liveHalted;
  const haltedAt = haltOverride ? haltOverride.at : (live && live.haltedAt) || null;
  const haltAction = async (action) => {
    setError(''); setBusy('halt');
    try {
      if (viewOnly) throw new Error(VIEW_ONLY);
      let s = session;
      if (!s) s = await walletConnect(saved.kind || 'browser');
      if (s.address.toLowerCase() !== String(saved.address).toLowerCase()) throw new Error('The connected wallet is not the owner wallet. Reconnect the owner wallet.');
      setSession(s);
      const message = `Metraxia ${action}\nOwner: ${s.address}\nTime: ${new Date().toISOString()}`;
      const signature = await signText(s, message);
      const r = await fetch('/api/halt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: s.address, action, message, signature }) });
      let j = {};
      try { j = await r.json(); } catch (e2) { /* ignore */ }
      if (!r.ok) throw new Error('Signed, but the site could not ' + action + (j.error ? ': ' + j.error + ' (' + r.status + ')' : '') + '. Try again.');
      setHaltOverride({ halted: action === 'halt', at: j.at || Date.now() });
      return true;
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
      return false;
    } finally { setBusy(''); }
  };

  // ---- any request the owner wallet signs: alerts on or off, deleting the profile ----
  const ownerRequest = async (path, action) => {
    setError(''); setBusy(action);
    try {
      if (viewOnly) throw new Error(VIEW_ONLY);
      let s = session;
      if (!s) s = await walletConnect(saved.kind || 'browser');
      if (s.address.toLowerCase() !== String(saved.address).toLowerCase()) throw new Error('The connected wallet is not the owner wallet. Reconnect the owner wallet.');
      setSession(s);
      const message = `Metraxia ${action}\nOwner: ${s.address}\nTime: ${new Date().toISOString()}`;
      const signature = await signText(s, message);
      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: s.address, action, message, signature }) });
      let j = {};
      try { j = await r.json(); } catch (e2) { /* ignore */ }
      if (!r.ok) throw new Error(j.error ? j.error + ' (' + r.status + ')' : 'Request failed (' + r.status + ')');
      return j;
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
      return null;
    } finally { setBusy(''); }
  };

  // ---- review and swap the agent's open trade offer, from the user's own wallet ----
  const [swap, setSwap] = useState({ phase: 'idle' });
  const resetSwap = () => setSwap({ phase: 'idle' });
  const friendly = (e) => {
    const m = String(e && e.message ? e.message : e);
    return (e && e.code === 4001) || /reject|denied|cancel/i.test(m) ? 'You cancelled in your wallet. Nothing was sent.' : m;
  };
  const prepareSwap = async (offer) => {
    setSwap({ phase: 'quoting', offer });
    try {
      const r = await fetch('/api/swap-build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: saved.address, offerId: offer.id }) });
      let j = {};
      try { j = await r.json(); } catch (e2) { /* ignore */ }
      if (!r.ok || !j.ok) throw new Error(j.error || 'Could not get a live quote. Try again in a minute.');
      setSwap({ phase: 'ready', offer, quote: j });
    } catch (e) { setSwap({ phase: 'error', offer, error: friendly(e), canRetry: true }); }
  };
  const sendSwap = async () => {
    const { offer, quote } = swap;
    if (!offer || !quote) return false;
    if (viewOnly) { setSwap({ phase: 'ready', offer, quote }); return false; }
    setSwap({ phase: 'sending', offer, quote });
    let txHash = '';
    try {
      let s = session;
      if (!s) s = await walletConnect(saved.kind || 'browser');
      if (s.address.toLowerCase() !== String(saved.address).toLowerCase()) throw new Error('The connected wallet is not the owner wallet. Reconnect the owner wallet.');
      setSession(s);
      txHash = await sendCalls(s, quote.calls);
    } catch (e) { setSwap({ phase: 'error', offer, quote, error: friendly(e), canRetry: false }); return false; }
    setSwap({ phase: 'confirming', offer, quote, txHash });
    for (let i = 0; i < 10; i++) {
      try {
        const r = await fetch('/api/swap-confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: saved.address, offerId: offer.id, txHash }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { setSwap({ phase: 'done', offer, quote, txHash }); return true; }
        if (r.status === 409) break;
      } catch (e) { /* try again */ }
      await new Promise((res) => setTimeout(res, 3000));
    }
    setSwap({ phase: 'done', offer, quote, txHash, note: 'Your swap went through on Base. Its receipt is still being recorded.' });
    return true;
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
    if (!saved.address) { setBalance(null); return undefined; }
    let alive = true;
    const run = () => usdcBalance(saved.address).then((b) => { if (alive) setBalance(b); }).catch(() => { if (alive) setBalance(null); });
    run();
    const t = setInterval(run, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [saved.address]);

  return { saved, done, screen, stepId, firstOpen, go, back, busy, error, setError, connect, disconnect, setEligible, finishAccount, finishFund, compile, ready, confirmMandate, paper, agentAddress, balance, live, pending, signApproval, signed, useAddress, viewOnly, usePractice, isSmart, agent, swap, wcUri, cancelWc, prepareSwap, sendSwap, resetSwap, halted, haltedAt, haltAction, ownerRequest };
}

export const COUNTRIES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
export function countryList() {
  let names;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { names = null; }
  return COUNTRIES.map((c) => [c, names ? names.of(c) || c : c]).sort((a, b) => a[1].localeCompare(b[1]));
}
