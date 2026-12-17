import React, { useEffect, useRef, useState } from 'react';
import './app.css';
import { Icon, Link, Mark, Spark } from '../ui.jsx';
import { ago, compactUsd, describe, money, pct, useMyAgent, useStocks, useTape } from '../data.js';
import { DEFAULT_MANDATE_TEXT, STARTERS } from './compile.js';
import CheckTrade from './CheckTrade.jsx';
import Hindsight from './Hindsight.jsx';
import { CHIPS, STEPS, agentText, countryList, missingRules, useApp } from './useApp.js';
import { holdings, useCountdown } from './book.js';
import { shortAddr } from './wallet.js';
import { MASCOT } from '../mascot.js';
import Receipts, { inputsOf, short, statusWord } from './Receipts.jsx';
import { HaltModal, HaltedMain } from './Halt.jsx';
import Settings, { YourData } from './Settings.jsx';
import Search, { factsOf, usd, useCandles } from './Search.jsx';
import WcSheet from './WcSheet.jsx';

/* extra icons for the app */
const X = {
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  chat: <path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />,
  finger: <><path d="M6.5 10a5.5 5.5 0 0 1 11 0v1" /><path d="M12 10v5.5c0 2-.6 3.5-1.6 4.8M8.5 11v4c0 1.6-.4 3-1 4M15.5 11.5v3.5c0 1.4-.2 2.6-.6 3.6" /></>,
  back: <path d="M15 6l-6 6 6 6" />,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></>,
  key: <><circle cx="8" cy="15" r="3.5" /><path d="M10.5 12.5L19 4M16 7l2.5 2.5" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
};
function AI({ n, size = 22 }) {
  return X[n] ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{X[n]}</svg>
  ) : <Icon name={n} size={size} />;
}

const since = (ts) => { const a = ago(ts); return !a || a === 'Now' ? 'just now' : a + ' ago'; };
const copy = (t) => { try { navigator.clipboard.writeText(t); } catch (e) { /* ignore */ } };

/* ---------- wallet picker ---------- */
function WalletModal({ app, onClose }) {
  const OPTS = [
    ['appkit', 'All wallets', 'MetaMask, Bitget, Binance, Trust, Rainbow and more', 'wallet', true],
    ['passkey', 'Passkey smart wallet', 'Face ID or fingerprint, no extension', 'finger', true],
    ['coinbase', 'Coinbase Wallet', 'Connect with the Coinbase app or extension', 'lock'],
    ['browser', 'Browser extension', 'MetaMask, Rabby and other extensions on a laptop', 'wallet'],
    ['walletconnect', 'WalletConnect', 'Scan with a mobile wallet', 'sparkle'],
  ];
  const [addrOpen, setAddrOpen] = useState(false);
  const [addr, setAddr] = useState('');
  const pick = async (k) => {
    if (await app.connect(k)) onClose();
  };
  return (
    <div className="ax-modal" role="dialog" aria-modal="true" aria-label="Connect wallet" onClick={onClose}>
      <div className="ax-mcard" onClick={(e) => e.stopPropagation()}>
        <div className="ax-mhead">
          <span className="ax-mico"><AI n="wallet" size={26} /></span>
          <div><h2>Connect wallet</h2><p>Choose how you want to sign in</p></div>
          <button type="button" className="ax-x" aria-label="Close" onClick={onClose}><AI n="x" size={18} /></button>
        </div>
        <div className="ax-mrow"><span className="ax-base"><i />Base network</span><a href="https://ethereum.org/en/wallets/" target="_blank" rel="noreferrer">New to wallets? Learn more</a></div>
        <div className="ax-opts">
          {OPTS.map(([k, t, s, ic, rec]) => (
            <button key={k} type="button" className={'ax-opt' + (rec ? ' rec' : '')} disabled={Boolean(app.busy)} onClick={() => pick(k)}>
              <span className="ax-oico"><AI n={ic} size={24} /></span>
              <span className="ax-otxt"><b>{t}</b><small>{app.busy === k ? 'Waiting for your wallet…' : s}</small></span>
              {rec && <em>Recommended</em>}
              <AI n="chevron" size={20} />
            </button>
          ))}
        </div>
        <button type="button" className="ax-paste" onClick={() => setAddrOpen(!addrOpen)}><AI n="key" size={20} />Paste your wallet address (view only)</button>
        {addrOpen && (
          <div className="ax-addrin">
            <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="0x…" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Wallet address" />
            <button type="button" onClick={() => { if (app.useAddress(addr)) onClose(); }}>Use address</button>
            <p>View only. Copy the address from your phone. Signing (your mandate and approvals) is done on your phone with the same wallet.</p>
          </div>
        )}
        {app.error && <p className="ax-err" role="alert">{app.error}</p>}
        <div className="ax-note"><AI n="shieldCheck" size={22} /><p><b>Connecting is read-only.</b> Metraxia cannot move your funds without your signature and the limits you set.</p></div>
        <p className="ax-terms">By connecting you agree to the <Link to="/legal">Terms</Link> and <Link to="/legal">Privacy policy</Link></p>
      </div>
    </div>
  );
}

/* ---------- main panels ---------- */
const Head = ({ title, step }) => (
  <div className="ax-head"><h2>{title}</h2>{step && <span className="ax-step">Step {step} of {STEPS.length}</span>}</div>
);

function Connect({ openModal }) {
  return (
    <div className="ax-center">
      <span className="ax-orb"><i /><i /><b><AI n="wallet" size={62} /></b></span>
      <h2>Welcome to Metraxia</h2>
      <p>Connect your wallet so your agent can start working. Nothing runs until you set your rules and confirm them.</p>
      <button type="button" className="ax-big" onClick={openModal}><AI n="wallet" size={26} />Connect wallet</button>
      <small><AI n="lock" size={18} />Metraxia never holds your funds</small>
    </div>
  );
}

function Eligibility({ app }) {
  const [region, setRegion] = useState(app.saved.region ?? '');
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  const [list] = useState(countryList);
  const us = region === 'US';
  const ok = region && !us && a && b;
  return (
    <>
      <Head title="Confirm eligibility" step={2} />
      <div className="ax-bar"><AI n="wallet" size={22} /><b>Wallet connected</b><code>{shortAddr(app.saved.address)}</code><span className="ax-badge"><i />Base</span></div>
      <div className="ax-paper">
        <h3>Before you start</h3>
        <p>Tokenized stocks on Base are only available to people in eligible jurisdictions outside the US. Trading stays blocked until you confirm.</p>
        <label className="ax-lab" htmlFor="ax-country">Where do you live?</label>
        <select id="ax-country" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">Select your country</option>
          {list.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
        {us && <p className="ax-warn">Tokenized stocks are not available to people in the US.</p>}
        <label className="ax-check"><input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} /><span />I am not a US person</label>
        <div className="ax-split">
          <label className="ax-check"><input type="checkbox" checked={b} onChange={(e) => setB(e.target.checked)} /><span />I understand Metraxia is not investment advice and never holds my funds</label>
          <button type="button" className="ax-go" disabled={!ok} onClick={() => app.setEligible(region)}>Continue</button>
        </div>
      </div>
    </>
  );
}

function Account({ app }) {
  return (
    <>
      <Head title="Create smart account" step={3} />
      <div className="ax-paper">
        <h3>{app.isSmart ? 'Your smart account is ready' : 'Your account'}</h3>
        <p>{app.isSmart ? 'Connecting with a passkey created your smart account on Base. It is the account your funds sit in.' : 'This is the wallet you connected. It is the account your funds sit in.'} Metraxia never holds your funds, and nothing moves without your signature over the limits you set.</p>
        <div className="ax-addr"><code>{app.saved.address}</code><button type="button" onClick={() => copy(app.saved.address)}><AI n="copy" size={18} />Copy</button></div>
        <div className="ax-split"><span /><button type="button" className="ax-go" onClick={app.finishAccount}>Continue</button></div>
      </div>
    </>
  );
}

function Fund({ app }) {
  const funded = app.balance !== null && app.balance > 0;
  return (
    <>
      <Head title="Fund account" step={4} />
      <div className="ax-paper">
        <h3>Add USDC on Base</h3>
        <p>Send USDC on the Base network to your account address. Only send on Base.</p>
        <div className="ax-addr"><code>{app.saved.address}</code><button type="button" onClick={() => copy(app.saved.address)}><AI n="copy" size={18} />Copy</button></div>
        <p className="ax-bal">USDC balance <b>{app.balance === null ? 'checking…' : money(app.balance)}</b></p>
        <div className="ax-split">
          <button type="button" className="ax-alt" onClick={app.usePractice}>Practice with a paper balance instead</button>
          <button type="button" className="ax-go" disabled={!funded} onClick={app.finishFund}>Continue</button>
        </div>
        <p className="ax-fine">A paper balance is practice money: real prices, simulated trades, nothing real moves.</p>
      </div>
    </>
  );
}

function Mandate({ app, text, setText, compiled, setCompiled, taRef, confirm, onPast }) {
  const rej = compiled ? compiled.rejected.length : 0;
  const miss = missingRules(compiled);
  const add = (sentence) => { const t = (text.trim() + ' ' + sentence).trim(); setText(t); setCompiled(app.compile(t)); };
  const signed = app.saved.mandate && app.saved.mandate.text === text;
  return (
    <>
      <Head title="Write your mandate" step={5} />
      <div className="ax-paper ax-ta">
        <span className="ax-lab">Your rules, in plain English</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Starter rules, examples only">
          {STARTERS.map(([name, rules]) => <button key={name} type="button" title="An example you can edit. Not investment advice." style={{ border: '1.5px solid currentColor', borderRadius: 20, background: 'transparent', color: 'inherit', padding: '3px 12px', cursor: 'pointer' }} onClick={() => { setText(rules); setCompiled(null); }}>{name}</button>)}
          <button type="button" style={{ border: '1.5px solid currentColor', borderRadius: 20, background: 'transparent', color: 'inherit', padding: '3px 12px', cursor: 'pointer', fontWeight: 700 }} onClick={onPast}>Hindsight</button>
        </div>
        <textarea ref={taRef} value={text} onChange={(e) => { setText(e.target.value); setCompiled(null); }} spellCheck={false} />
        <button type="button" className="ax-compile" disabled={!app.ready || !text.trim()} onClick={() => setCompiled(app.compile(text))}><AI n="sparkle" size={17} />{app.ready ? 'Compile' : 'Loading tokens…'}</button>
      </div>
      <div className="ax-rules">
        <div className="ax-rhead"><b>Compiled rules</b><span>{compiled ? `${compiled.understood.length} accepted, ${rej} rejected` : 'Press Compile to check your rules'}</span></div>
        {compiled && compiled.understood.map((u) => <div key={u} className="ax-rule"><span><AI n="check" size={16} /></span>{u}</div>)}
        {compiled && compiled.rejected.map((r) => (
          <div key={r.text} className="ax-rej">
            <span><AI n="x" size={22} /></span>
            <div><b>Rule rejected</b><em>"{r.text}"</em><p>{r.reason}</p></div>
            <button type="button" onClick={() => taRef.current && taRef.current.focus()}>Edit rule</button>
          </div>
        ))}
      </div>
      {compiled && !rej && miss.length > 0 && (
        <div className="ax-miss">
          <p><b>Almost there.</b> A mandate must say how much one stock can be and when your agent must ask you. Add what is missing:</p>
          {miss.map((m) => <button key={m.key} type="button" onClick={() => add(m.add)}>+ {m.add}</button>)}
        </div>
      )}
      <div className="ax-confirm">
        <p>{signed ? (app.saved.mandate.delivered ? 'Mandate signed and sent to your agent.' : 'Mandate signed and saved here, but the site could not store it' + (app.saved.mandate.problem ? ': ' + app.saved.mandate.problem : '') + '.') : !compiled ? 'Compile your rules, then confirm.' : miss.length && !rej ? 'Add the missing rules above, then confirm.' : rej ? `${rej} rule${rej > 1 ? 's' : ''} need${rej > 1 ? '' : 's'} rewriting before you can confirm.` : 'Confirming asks your wallet for a signature. It costs no gas.'}</p>
        <button type="button" className="ax-go" disabled={!compiled || rej > 0 || miss.length > 0 || Boolean(app.busy)} onClick={confirm}>{app.busy === 'sign' ? 'Waiting for wallet…' : signed ? 'Sign again' : 'Confirm rules'}</button>
      </div>
      {app.error && <p className="ax-err dark" role="alert">{app.error}</p>}
    </>
  );
}

function Home({ app, d, st, h, onHalt, onCheck }) {
  const paper = Boolean(h && st && !st.empty && st.paperMode);
  const value = h ? h.total : d.portfolioTotalUsd;
  return (
    <>
      <div className="ax-head"><h2>Portfolio</h2>{st && !st.empty && st.mandateVersion !== undefined && <span className="ax-step">Mandate v{st.mandateVersion}</span>}</div>
      <div className="ax-value"><b>{money(value)}</b><span>{h ? `${paper ? 'Paper balance, simulated fills. ' : ''}Cash ${money(h.cash)}` : value === undefined ? 'No receipts yet' : 'From your latest receipt'}</span></div>
      <div className={'ax-agent ' + app.agent.state}><span className="ax-dot" /><div><b>{agentText(app.agent)[0]}</b><p>{agentText(app.agent)[1]}</p></div></div>
      {h && h.rows.length ? (
        <div className="ax-pos">
          {h.rows.slice(0, 4).map((r) => (
            <div key={r.ticker} className="ax-prow">
              <span className="logo-badge"><Mark ticker={r.ticker} size={22} /></span>
              <b>{r.ticker}<small>{String(r.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</small></b>
              <b>{money(r.value)}</b>
              <span className="ax-bar2"><i style={{ width: Math.min(100, r.share * 2.5) + '%' }} /></span>
              <em>{r.share.toFixed(1)}%</em>
            </div>
          ))}
        </div>
      ) : (
        <div className="ax-empty"><AI n="lock" size={26} /><div><b>Positions</b><p>Your holdings appear here once your agent holds something. Nothing is estimated.</p></div></div>
      )}
      <div className="ax-stats"><div><b>{d.total}</b><span>Trades checked</span></div><div><b>{d.blocked}</b><span>Blocked</span></div><div><b>{d.waiting}</b><span>Waiting for you</span></div></div>
      {app.saved.mandate && <p className="ax-foot">Mandate signed {since(Date.parse(app.saved.mandate.at))}<button type="button" className="hl-link" onClick={onHalt}>Kill switch</button><button type="button" className="hl-link" onClick={onCheck}>Check a trade</button></p>}
    </>
  );
}

function ReviewModal({ app, offer, stocks, setModal, onClose }) {
  const s = stocks.find((x) => String(x.address).toLowerCase() === String(offer.token).toLowerCase()) || stocks.find((x) => x.ticker === offer.symbol);
  const left = useCountdown(offer.expiresAt);
  const sw = app.swap;
  const q = sw.quote && sw.quote.summary;
  const phase = sw.phase;
  const expired = left === 'Expired' && phase !== 'done' && phase !== 'confirming';
  const busy = phase === 'quoting' || phase === 'sending' || phase === 'confirming';
  useEffect(() => { app.prepareSwap(offer); return () => app.resetSwap(); }, [offer.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = expired ? 'Expired'
    : phase === 'quoting' ? 'Getting a live quote…'
    : phase === 'sending' ? 'Waiting for your wallet…'
    : phase === 'confirming' ? 'Recording on Base…'
    : phase === 'done' ? 'Swapped'
    : phase === 'error' ? 'Try again'
    : app.viewOnly ? 'Connect wallet to swap' : 'Swap';
  const act = () => {
    if (app.viewOnly) { onClose(); setModal(true); return; }
    if (phase === 'error' && !sw.quote) { app.prepareSwap(offer); return; }
    app.sendSwap();
  };
  return (
    <div className="ax-modal" role="dialog" aria-modal="true" aria-label="Review trade" onClick={onClose}>
      <div className="ax-mcard ax-sign" onClick={(e) => e.stopPropagation()}>
        <div className="ax-mhead">
          <span className="ax-mico"><AI n="shieldCheck" size={26} /></span>
          <div><h2>{phase === 'done' ? 'Swap done' : 'Review trade'}</h2><p>{offer.explain || offer.rationale}</p></div>
          <button type="button" className="ax-x" aria-label="Close" onClick={onClose}><AI n="x" size={18} /></button>
        </div>
        <div className="ax-trade">
          <span className="logo-badge">{s ? <Mark ticker={s.ticker} size={30} /> : null}</span>
          <div><b>{offer.side === 'buy' ? 'Buy' : 'Sell'} {offer.symbol ?? (s && s.ticker) ?? 'token'}</b><small>Tokenized stock on Base</small></div>
          <div className="ax-amt"><b>{money(offer.amountUsd)}</b><small>{q ? `you receive about ${money(q.amountOutUsd)}` : ''}</small></div>
          <p>{q && q.gasUsd ? `Network fee about ${money(q.gasUsd)}  ·  ` : ''}{phase === 'done' ? 'Done' : `Offer expires in ${left}`}</p>
        </div>
        <div className="ax-who">
          <div><b><AI n="lock" size={18} />Agent</b><small>Proposes only. It holds no keys and no funds.</small></div>
          <div className="you"><b><AI n="key" size={18} />You</b><small>The swap goes from your own wallet.</small></div>
        </div>
        {offer.explainedBy === 'bankr' && <p className="ax-fine">Reason written with Bankr.</p>}
        <p className="ax-fine">The swap fails rather than fill more than 1% worse than quoted. {sw.quote && sw.quote.needsApproval ? 'Your wallet first asks for a one-time approval to spend the exact amount.' : ''}</p>
        {sw.error && <p className="ax-err" role="alert">{sw.error}</p>}
        {sw.note && <p className="ax-fine">{sw.note}</p>}
        {phase === 'done'
          ? <button type="button" className="ax-signbtn" onClick={() => window.open('https://basescan.org/tx/' + sw.txHash, '_blank', 'noopener')}>View on Basescan</button>
          : <button type="button" className="ax-signbtn" disabled={busy || expired} onClick={act}>{label}</button>}
        <div className="ax-sign2"><button type="button" onClick={onClose}>{phase === 'done' ? 'Close' : 'Not now'}</button></div>
        {phase !== 'done' && <p className="ax-fine">Not now just closes this. An offer nobody swaps expires on its own.</p>}
      </div>
    </div>
  );
}

function Live({ sd }) {
  const stocks = sd?.stocks ?? [];
  const rows = stocks.slice(0, 5);
  return (
    <>
      <div className="ax-head"><h2>Live activity</h2><span className="ax-step"><i className="ax-dot" />{sd ? 'Live prices' : 'Loading'}</span></div>
      <div className="ax-th"><span>Stock</span><span>Price</span><span>24h</span><span>Trend</span><span>Gap</span></div>
      <div className="ax-tbl">
        {rows.length === 0 && <p className="ax-foot">{sd ? 'No stocks found.' : 'Loading live prices…'}</p>}
        {rows.map((s) => {
          const down = s.change24h < 0;
          return (
            <div key={s.ticker} className="ax-tr">
              <span className="ax-co"><span className="logo-badge"><Mark ticker={s.ticker} size={22} /></span><b>{s.ticker}<small>{String(s.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</small></b></span>
              <b>{money(s.dexPrice ?? s.refPrice)}</b>
              <span className={'ax-chg' + (down ? ' dn' : '')}>{Number.isFinite(s.change24h) ? `${down ? '▼' : '▲'} ${Math.abs(s.change24h).toFixed(1)}%` : '—'}</span>
              <Spark points={s.trend} down={down} w={96} h={28} />
              <span className="ax-gap">{Number.isFinite(s.gapPct) ? pct(s.gapPct) : '—'}</span>
            </div>
          );
        })}
      </div>
      <p className="ax-foot">{stocks.length ? `${rows.length} of ${stocks.length} stocks shown` : ''}</p>
    </>
  );
}

/* ---------- the shell ---------- */
export default function AppDesktop() {
  const { data: sd } = useStocks();
  const { data: tape } = useTape();
  const { rec, st } = useMyAgent();
  const d = describe(rec?.receipts ?? []);
  const stocks = sd?.stocks ?? [];
  const app = useApp({ stocks, st });
  const [modal, setModal] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rxOpen, setRxOpen] = useState(null);
  const [checkOpen, setCheckOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [haltMode, setHaltMode] = useState(null);
  const [text, setText] = useState(app.saved.mandate?.text ?? DEFAULT_MANDATE_TEXT);
  const [compiled, setCompiled] = useState(null);
  const taRef = useRef(null);
  const sc = app.screen;
  const [pick, setPick] = useState('AAPL');
  const [tf, setTf] = useState('1H');
  const cd = useCandles(sc === 'search' ? pick : null, tf);
  const selStock = stocks.find((x) => x.ticker === pick);
  const setup = STEPS.findIndex((s) => s[0] === sc);

  const confirm = () => { if (app.viewOnly) { setModal(true); return; } app.confirmMandate(text, compiled.understood); };
  const rejN = compiled ? compiled.rejected.length : 0;
  const miss = missingRules(compiled);
  const addAll = () => { const t = [text.trim(), ...miss.map((m) => m.add)].join(' '); setText(t); setCompiled(app.compile(t)); };
  const first = (f) => d.items.find(f);
  const apv = first((i) => i.status === 'Approved');
  const blk = first((i) => i.status === 'Blocked');
  const wait = first((i) => i.waiting);
  const offer = st && !st.empty && st.offer && st.offer.expiresAt > Date.now() ? st.offer : null;
  const h = holdings(st && !st.empty ? st.paper : null, stocks);
  const halted = app.halted;
  const showHalt = halted && sc === 'home';
  const rxSel = sc === 'receipts' && rxOpen ? d.items.find((i) => i.r.hash === rxOpen) : null;

  let cards; let cta;
  if (sc === 'connect') {
    cards = [['pulse', 'Activity', d.total ? `${d.total} trades checked` : 'No trades yet'], ['doc', 'Mandate', app.saved.mandate ? 'Signed' : 'Not written yet'], ['wallet', 'Wallet', 'Not connected']];
    cta = { label: 'Connect wallet', onClick: () => setModal(true) };
  } else if (sc === 'eligibility') {
    cards = [['check', 'Wallet', 'Connected'], ['shield', 'Eligibility', 'Needs confirming'], ['key', 'Next up', 'Agent account']];
    cta = { label: 'Continue', disabled: true, outline: true };
  } else if (sc === 'account' || sc === 'fund') {
    cards = [['check', 'Wallet', 'Connected'], ['shield', 'Eligibility', 'Confirmed'], ['key', 'Next up', sc === 'account' ? 'Fund account' : 'Your mandate']];
    cta = { label: 'Continue', disabled: true, outline: true };
  } else if (sc === 'mandate') {
    cards = [['doc', 'Mandate', app.saved.mandate ? 'Signed' : 'Draft'], ['check', 'Compiler', compiled ? `${compiled.understood.length} rules accepted` : 'Not compiled'], ['x', 'Needs you', compiled ? (rejN ? `${rejN} rule to rewrite` : miss.length ? `${miss.length} rule${miss.length > 1 ? 's' : ''} to add` : 'All rules accepted') : 'Compile your rules']];
    cta = rejN ? { label: 'Edit rule', onClick: () => taRef.current && taRef.current.focus() } : miss.length ? { label: 'Add missing rules', onClick: addAll } : { label: 'Confirm rules', disabled: !compiled || Boolean(app.busy), onClick: confirm };
  } else if (sc === 'search') {
    const mt = app.saved.mandate && app.saved.mandate.text;
    const named = mt ? new RegExp('\\b' + pick + '\\b', 'i').test(mt) : false;
    const livePrice = selStock && Number.isFinite(selStock.dexPrice) ? selStock.dexPrice : selStock ? selStock.refPrice : undefined;
    cards = [['pulse', pick, livePrice !== undefined ? usd(livePrice) : 'Loading price'], ['shield', 'Price gap', selStock && Number.isFinite(selStock.gapPct) ? `${selStock.gapPct.toFixed(2)}% from reference` : 'Not available'], ['doc', 'Your mandate', mt ? (named ? `Mentions ${pick}` : `Does not mention ${pick}`) : 'Not written yet']];
    cta = { label: 'Write a rule', onClick: () => app.go('mandate') };
  } else if (showHalt) {
    cards = [['check', 'Approved', apv ? apv.what : 'Nothing yet'], ['x', 'Cancelled', 'Open trade offers'], ['lock', 'Halted', app.haltedAt ? `By you, ${new Date(app.haltedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'By you']];
    cta = { label: 'Resume trading', onClick: () => setHaltMode('resume') };
  } else if (rxSel) {
    cards = [['doc', 'Mandate', rxSel.r.mandateHash ? short(rxSel.r.mandateHash) : 'Not recorded'], ['key', 'Signed', 'By your agent'], [rxSel.status === 'Blocked' ? 'x' : 'check', statusWord(rxSel), rxSel.what]];
    cta = rxSel.r.txHash ? { label: 'View on Basescan', onClick: () => window.open('https://basescan.org/tx/' + rxSel.r.txHash, '_blank', 'noopener') } : { label: 'Copy receipt', onClick: () => copy(JSON.stringify(rxSel.r, null, 2)) };
  } else {
    cards = [['check', 'Approved', apv ? apv.what : 'Nothing yet'], ['x', 'Blocked', blk ? blk.what : 'Nothing yet'], ['pulse', 'Needs you', offer ? `${offer.symbol ?? 'Trade'} ${offer.side}, ${money(offer.amountUsd)}` : wait ? wait.what : 'Nothing waiting']];
    cta = offer ? { label: 'Review trade', onClick: () => setReviewOpen(true) } : { label: 'Live activity', onClick: () => app.go('live') };
  }

  const latest = d.items[0];
  const market = sc === 'home' || sc === 'live' || sc === 'receipts' || sc === 'settings' || sc === 'search';
  const nav = [['home', 'home', 'Home'], ['search', 'search', 'Stocks'], ['mandate', 'grid', 'Mandate'], ['chat', 'chat', 'Chat', true], ['live', 'pulse', 'Live activity']];

  return (
    <div className="stage">
      <div className="frame ax-frame">
        <div className="ax">
          {app.wcUri && <WcSheet uri={app.wcUri} onCancel={app.cancelWc} />}
          <aside className="ax-rail" aria-label="App">
            <Link to="/" className="ax-logo" aria-label="Metraxia home"><img src={MASCOT} alt="Metraxia mascot" draggable="false" style={{ width: '100%', height: '100%', display: 'block', borderRadius: '50%', objectFit: 'cover' }} /></Link>
            <div className="ax-nav">
              {nav.map(([id, ic, label, off]) => (
                <button key={id} type="button" className={sc === id || (id === 'home' && sc !== 'live' && sc !== 'mandate' && sc !== 'settings' && sc !== 'search') ? 'on' : ''} aria-label={label} title={label} aria-disabled={off ? 'true' : undefined} onClick={() => (off ? null : app.go(id))}><AI n={ic} size={24} /></button>
              ))}
            </div>
            <Link to="/safety" className="ax-shield" aria-label="Safety"><AI n="shield" size={26} /></Link>
            <button type="button" className={'ax-wallet' + (app.saved.address ? ' on' : '')} aria-label={app.saved.address ? 'Settings' : 'Connect wallet'} title={app.saved.address ? 'Settings' : 'Connect wallet'} onClick={() => { if (!app.saved.address) setModal(true); else app.go('settings'); }}><AI n="wallet" size={28} /></button>
          </aside>

          <button type="button" className="ax-back" aria-label="Back" aria-disabled={sc === 'connect' ? 'true' : undefined} onClick={() => (sc === 'connect' ? null : app.back())}><AI n="back" size={26} /></button>

          <section className="ax-main">{
            sc === 'connect' ? <Connect openModal={() => setModal(true)} />
            : sc === 'eligibility' ? <Eligibility app={app} />
            : sc === 'account' ? <Account app={app} />
            : sc === 'fund' ? <Fund app={app} />
            : sc === 'mandate' ? <Mandate app={app} text={text} setText={setText} compiled={compiled} setCompiled={setCompiled} taRef={taRef} confirm={confirm} onPast={() => setPastOpen(true)} />
            : sc === 'search' ? <Search stocks={stocks} pick={pick} setPick={setPick} tf={tf} setTf={setTf} cd={cd} copy={copy} />
            : sc === 'live' ? <Live sd={sd} />
            : sc === 'settings' ? <Settings app={app} halted={halted} onHalt={() => setHaltMode(halted ? 'resume' : 'halt')} />
            : sc === 'receipts' ? <Receipts items={d.items} all={rec?.receipts ?? []} onBack={() => app.go('home')} compact open={rxOpen} setOpen={setRxOpen} />
            : showHalt ? <HaltedMain at={app.haltedAt} value={h ? h.total : d.portfolioTotalUsd} busy={app.busy === 'halt'} onResume={() => setHaltMode('resume')} />
            : <Home app={app} d={d} st={st} h={h} onHalt={() => setHaltMode('halt')} onCheck={() => setCheckOpen(true)} />
          }</section>

          <section className="ax-bottom">
            <div className="ax-list">
              {setup >= 0 || !market ? (
                <>
                  <h3>Your setup</h3>
                  <ol>{STEPS.map(([id, label], i) => (
                    <li key={id} className={app.done[i] ? 'done' : i === app.firstOpen ? 'cur' : ''}><span>{app.done[i] ? <AI n="check" size={16} /> : i + 1}</span>{label}</li>
                  ))}</ol>
                </>
              ) : sc === 'settings' ? (
                <YourData app={app} />
              ) : sc === 'search' ? (
                <>
                  <h3>{pick} on Base</h3>
                  <ul className="ax-today">{factsOf(selStock, cd).map(([label, value, c], i) => <li key={label} style={c ? { cursor: 'pointer' } : undefined} title={c ? 'Click to copy' : undefined} onClick={c ? () => copy(c) : undefined}><AI n={['pulse', 'grid', 'wallet', 'key'][i]} size={20} />{label}<b>{value}</b></li>)}</ul>
                </>
              ) : showHalt ? (
                <>
                  <h3>To resume</h3>
                  <ol>{['Sign with your wallet', 'Agent restarts on your signed mandate', 'Checks run again on every trade'].map((t, i) => <li key={t} className={i === 0 ? 'cur' : ''}><span>{i + 1}</span>{t}</li>)}</ol>
                </>
              ) : sc === 'live' ? (
                <>
                  <div className="ax-lh"><h3>Market tape</h3><small>Large trades on Base</small></div>
                  <ul className="ax-tape">
                    {(tape?.trades ?? []).slice(0, 3).map((t) => (
                      <li key={t.tx ?? t.time + t.ticker}><span className="logo-badge"><Mark ticker={t.ticker} size={20} /></span><b>{t.ticker} {t.side}<small>{compactUsd(t.usd)}{t.venue ? `, ${t.venue}` : ''}</small></b><em>{ago(t.time)}</em></li>
                    ))}
                    {!(tape?.trades ?? []).length && <li className="none">{tape ? 'No large trades right now' : 'Loading…'}</li>}
                  </ul>
                </>
              ) : rxSel ? (
                <>
                  <h3>Inputs read</h3>
                  <ul className="ax-today">{inputsOf(rxSel.r).slice(0, 4).map(([ic, label, value]) => <li key={label}><AI n={ic} size={20} />{label}<b>{value}</b></li>)}</ul>
                </>
              ) : (
                <>
                  <h3>Today</h3>
                  <ul className="ax-today"><li><AI n="shieldCheck" size={20} />Trades checked<b>{d.total}</b></li><li><AI n="x" size={20} />Blocked<b>{d.blocked}</b></li><li><AI n="pulse" size={20} />Waiting for you<b>{d.waiting}</b></li></ul>
                </>
              )}
            </div>
            <div className="ax-checks">
              <div className="ax-chh"><span>Trade checks</span>{halted ? <em>Halt is on</em> : market ? null : <em>Ready</em>}</div>
              <div className="ax-chips">{CHIPS.map((c) => <span key={c}>{c}</span>)}</div>
              <div className="ax-dash"><i /><i /><i /><i /><i /></div>
            </div>
          </section>

          <aside className="ax-side">
            <div className="ax-pill">{halted && market ? <><AI n="lock" size={20} />Trading halted</> : market ? <><AI n={sd && sd.marketOpen ? 'sun' : 'moon'} size={20} />{sd ? (sd.marketOpen ? 'Market open' : 'Market closed') : 'Market'}</> : app.saved.address ? <><i className="ax-dot" /><code title="Click to copy your full address" style={{ cursor: 'pointer' }} onClick={() => copy(app.saved.address)}>{shortAddr(app.saved.address)}</code></> : <><AI n="wallet" size={20} />Not connected</>}</div>
            <div className="ax-stack">
              {cards.map(([ic, t, s], i) => (
                <div key={t} className={'ax-card c' + i}>
                  <span><AI n={ic} size={20} /></span><div><b>{t}</b><small>{s}</small></div>
                  {i === 2 && <button type="button" className={'ax-cta' + (cta.outline ? ' outline' : '')} disabled={cta.disabled} onClick={cta.onClick}>{cta.label}</button>}
                </div>
              ))}
            </div>
            <a href="#receipts" className="ax-rec" onClick={(e) => { e.preventDefault(); setRxOpen(null); app.go('receipts'); }}>
              <span className="ax-recp">Receipts</span><span className="ax-arrow"><AI n="arrowUR" size={20} /></span>
              <div className="ax-paper2"><b>{latest ? `Receipt ${latest.r.seq}` : 'No receipts yet'}</b><i /><i /><small><AI n="shield" size={16} />{latest ? 'Signed' : 'None yet'}</small></div>
            </a>
          </aside>
        </div>
        {modal && <WalletModal app={app} onClose={() => setModal(false)} />}
        {checkOpen && (
          <div className="ax-modal" role="dialog" aria-modal="true" aria-label="Check a trade" onClick={() => setCheckOpen(false)}>
            <div className="ax-mcard" onClick={(e) => e.stopPropagation()}>
              <CheckTrade address={app.saved.address} stocks={stocks} />
              <button type="button" className="ax-paste" onClick={() => setCheckOpen(false)}>Close</button>
            </div>
          </div>
        )}
        {pastOpen && (
          <div className="ax-modal" role="dialog" aria-modal="true" aria-label="Hindsight" onClick={() => setPastOpen(false)}>
            <div className="ax-mcard" style={{ maxHeight: '85%', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
              <Hindsight compiled={compiled} stocks={stocks} text={text} />
              <button type="button" className="ax-paste" onClick={() => setPastOpen(false)}>Close</button>
            </div>
          </div>
        )}
        {haltMode && <HaltModal app={app} mode={haltMode} onClose={() => setHaltMode(null)} onNeedWallet={() => { setHaltMode(null); setModal(true); }} />}
        {reviewOpen && offer && <ReviewModal app={app} offer={offer} stocks={stocks} setModal={setModal} onClose={() => setReviewOpen(false)} />}
      </div>
      <footer className="foot">
        <Link to="/legal" className="foot-pill"><Icon name="shield" size={18} /> Privacy policy</Link>
        <Link to="/legal" className="foot-pill">Terms</Link>
        <button type="button" className="foot-pill" style={{ font: 'inherit', cursor: 'pointer' }} onClick={() => { if (!app.saved.address) setModal(true); else if (app.saved.mandate) setHaltMode(halted ? 'resume' : 'halt'); else app.go('mandate'); }}><Icon name="power" size={18} /> Kill switch</button>
        <span className="foot-note">Not investment advice</span>
      </footer>
    </div>
  );
}
