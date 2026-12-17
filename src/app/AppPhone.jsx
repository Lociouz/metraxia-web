import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './phoneapp.css';
import { Mark } from '../ui.jsx';
import { ago, compactUsd, describe, money, pct } from '../data.js';
import { DEFAULT_MANDATE_TEXT, STARTERS } from './compile.js';
import CheckTrade from './CheckTrade.jsx';
import Hindsight from './Hindsight.jsx';
import { CHIPS, STEPS, agentText, countryList, missingRules } from './useApp.js';
import { holdings, useCountdown } from './book.js';
import { shortAddr } from './wallet.js';
import Receipts from './Receipts.jsx';
import Settings from './Settings.jsx';
import Search, { useCandles } from './Search.jsx';
import WcSheet from './WcSheet.jsx';

const copy = (t) => { try { navigator.clipboard.writeText(t); } catch (e) { /* ignore */ } };
const since = (ts) => { const a = ago(ts); return !a || a === 'Now' ? 'just now' : a + ' ago'; };


/** Review the agent's open trade, then swap from your own wallet. */
function ReviewSheet({ Ic, app, offer, setModal, onClose }) {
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
    <div className="ap-over" role="dialog" aria-modal="true" aria-label="Review trade" onClick={onClose}>
      <div className="ap-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div><h2>{phase === 'done' ? 'Swap done' : 'Review trade'}</h2><p className="sub">{offer.explain || offer.rationale}</p></div>
          <button type="button" className="iconbtn ap-x" aria-label="Close" onClick={onClose}><Ic n="close" /></button>
        </div>
        <div className="ap-trade">
          <b style={{ display: 'block' }}>{offer.side === 'buy' ? 'Buy' : 'Sell'} {offer.symbol}</b>
          <b style={{ display: 'block' }}>{money(offer.amountUsd)}</b>
          <small style={{ display: 'block' }}>{q ? `You pay about ${money(q.amountInUsd)} and receive about ${money(q.amountOutUsd)}. ${q.gasUsd ? 'Network fee about ' + money(q.gasUsd) + '. ' : ''}` : ''}{phase === 'done' ? 'Done.' : `Offer expires in ${left}`}</small>
        </div>
        <p className="ap-note"><Ic n="shield" s={18} /><span>This swap goes from your own wallet, and it fails rather than fill more than 1% worse than quoted. Metraxia never holds your funds. {sw.quote && sw.quote.needsApproval ? 'Your wallet first asks for a one-time approval to spend the exact amount.' : ''}</span></p>
        {offer.explainedBy === 'bankr' && <p className="ap-note" style={{ background: 'none', padding: 0 }}>Reason written with Bankr.</p>}
        {sw.error && <p className="ap-err" role="alert">{sw.error}</p>}
        {sw.note && <p className="ap-note" style={{ background: 'none', padding: 0 }}>{sw.note}</p>}
        {phase === 'done'
          ? <button type="button" className="btn main" onClick={() => window.open('https://basescan.org/tx/' + sw.txHash, '_blank', 'noopener')}>View on Basescan</button>
          : <button type="button" className="btn main" disabled={busy || expired} onClick={act}>{label}</button>}
        <button type="button" className="btn ghost" onClick={onClose}>{phase === 'done' ? 'Close' : 'Not now'}</button>
        {phase !== 'done' && <p className="ap-note" style={{ background: 'none', padding: 0 }}>Not now just closes this. An offer nobody swaps expires on its own.</p>}
      </div>
    </div>
  );
}

/** The app, phone layout. `kit` carries the phone shell's icons and header so the look stays identical. */
export default function AppPhone({ kit, go, app, modal, setModal, sd, rec, tape, st }) {
  const { Ic, Hero } = kit;
  const d = describe(rec?.receipts ?? []);
  const stocks = sd?.stocks ?? [];
  const h = holdings(st && !st.empty ? st.paper : null, stocks);
  const offer = st && !st.empty && st.offer && st.offer.expiresAt > Date.now() ? st.offer : null;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [text, setText] = useState(app.saved.mandate?.text ?? DEFAULT_MANDATE_TEXT);
  const [compiled, setCompiled] = useState(null);
  const [region, setRegion] = useState(app.saved.region ?? '');
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  const [tab, setTab] = useState('All');
  const [addrOpen, setAddrOpen] = useState(false);
  const [addr, setAddr] = useState('');
  const [list] = useState(countryList);
  const taRef = useRef(null);
  const sc = app.screen;
  const [pick, setPick] = useState('AAPL');
  const [tf, setTf] = useState('1H');
  const cd = useCandles(sc === 'search' ? pick : null, tf);
  const stepNo = STEPS.findIndex((s) => s[0] === sc) + 1;
  const rejN = compiled ? compiled.rejected.length : 0;
  const miss = missingRules(compiled);
  const addRule = (sentence) => { const t = (text.trim() + ' ' + sentence).trim(); setText(t); setCompiled(app.compile(t)); };
  const signed = app.saved.mandate && app.saved.mandate.text === text;
  const us = region === 'US';

  const TITLES = {
    connect: ['Get started', 'Connect your wallet so your agent can start working. Nothing runs until you set your rules and confirm them.'],
    eligibility: ['Confirm eligibility', 'Tokenized stocks on Base are only available to people in eligible jurisdictions outside the US.'],
    account: ['Create smart account', 'Your account on Base.'],
    fund: ['Fund account', 'Add USDC on Base to the agent account.'],
    mandate: ['Write your mandate', 'Say your rules in plain English. Nothing is active until you confirm.'],
    home: ['Portfolio', 'Real prices and what your agent has decided.'],
    live: ['Live activity', 'Real prices and large trades on Base.'],
    search: ['Stocks', 'Real candles from the Base pool of each stock on your watchlist.'],
    receipts: ['Receipts', 'Every decision your agent made, signed.'],
    settings: ['Settings', 'Wallet, alerts and your data.'],
  };
  const [title, lede] = TITLES[sc] ?? TITLES.home;

  const pickWallet = async (k) => {
    if (k === 'appkit') setModal(false);
    const ok = await app.connect(k);
    if (ok) setModal(false);
    else if (k === 'appkit') setModal(true);
  };
  const OPTS = [
    ['appkit', 'All wallets', 'MetaMask, Bitget, Binance, Trust, Rainbow and more', 'grid', true],
    ['passkey', 'Passkey smart wallet', 'Face ID or fingerprint, no extension', 'lock', true],
    ['coinbase', 'Coinbase Wallet', 'Connect with the Coinbase app or extension', 'bot'],
    ['browser', 'Browser wallet', 'Only inside a wallet app\'s own browser', 'grid'],
    ['walletconnect', 'WalletConnect', 'Scan with a mobile wallet', 'spark'],
  ];
  const Err = () => (app.error ? <p className="ap-err" role="alert">{app.error}</p> : null);
  const Addr = ({ v }) => (<div className="ap-addr"><code>{v}</code><button type="button" onClick={() => copy(v)}>Copy</button></div>);

  const rows = tab === 'Movers' ? [...stocks].sort((x, y) => Math.abs(y.change24h ?? 0) - Math.abs(x.change24h ?? 0)).slice(0, 3) : tab === 'Held' ? stocks.filter((s) => (h?.rows ?? []).some((r) => r.ticker === s.ticker && r.value > 0)) : stocks;

  return (
    <section className={'screen' + (kit.wide ? ' on' : '')} aria-label="App">
      {app.wcUri && <WcSheet uri={app.wcUri} onCancel={app.cancelWc} />}
      <Hero k="overview">
        <span className="chip">{stepNo ? <><Ic n="shield" s={16} />Step {stepNo} of {STEPS.length}</> : <><span className="dot" />{app.saved.address ? shortAddr(app.saved.address) : 'Not connected'}</>}</span>
        <h1 className="h1 lg">{title}</h1>
        <p className="lede">{lede}</p>
      </Hero>
      <div className="body">
        {!stepNo && (
          <div className="seg ap-seg" role="group" aria-label="App sections">
            {[['home', 'Home'], ['live', 'Live'], ['search', 'Stocks'], ['mandate', 'Mandate']].map(([id, l]) => <button key={id} type="button" aria-pressed={sc === id} onClick={() => app.go(id)}>{l}</button>)}
          </div>
        )}

        {sc === 'connect' && (
          <div className="tile ap-center">
            <span className="gl"><Ic n="lock" s={26} /></span>
            <h3>Welcome to Metraxia</h3>
            <p>Metraxia never holds your funds. Connecting only shares your public address.</p>
            <button type="button" className="cta plain" onClick={() => setModal(true)}>Connect wallet</button>
          </div>
        )}

        {sc === 'eligibility' && (
          <div className="tile ap-form">
            <div className="ap-bar"><b>Wallet connected</b><code>{shortAddr(app.saved.address)}</code></div>
            <label className="ap-lab" htmlFor="ap-country">Where do you live?</label>
            <select id="ap-country" className="ap-select" value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">Select your country</option>
              {list.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
            {us && <p className="ap-err">Tokenized stocks are not available to people in the US.</p>}
            <label className="ap-check"><input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} /><span />I am not a US person</label>
            <label className="ap-check"><input type="checkbox" checked={b} onChange={(e) => setB(e.target.checked)} /><span />I understand Metraxia is not investment advice and never holds my funds</label>
            <button type="button" className="btn main" disabled={!(region && !us && a && b)} onClick={() => app.setEligible(region)}>Continue</button>
          </div>
        )}

        {sc === 'account' && (
          <div className="tile ap-form">
            <h3>{app.isSmart ? 'Your smart account is ready' : 'Your account'}</h3>
            <p>{app.isSmart ? 'Connecting with a passkey created your smart account on Base. It is the account your funds sit in.' : 'This is the wallet you connected. It is the account your funds sit in.'} Metraxia never holds your funds, and nothing moves without your signature over the limits you set.</p>
            <Addr v={app.saved.address} />
            <button type="button" className="btn main" onClick={app.finishAccount}>Continue</button>
          </div>
        )}

        {sc === 'fund' && (
          <div className="tile ap-form">
            <h3>Add USDC on Base</h3>
            <p>Send USDC on the Base network to your account address. Only send on Base.</p>
            <Addr v={app.saved.address} />
            <p className="ap-bal">USDC balance <b>{app.balance === null ? 'checking…' : money(app.balance)}</b></p>
            <button type="button" className="btn main" disabled={!(app.balance !== null && app.balance > 0)} onClick={app.finishFund}>Continue</button>
            <button type="button" className="btn ghost" onClick={app.usePractice}>Practice with a paper balance instead</button>
            <p>A paper balance is practice money: real prices, simulated trades, nothing real moves.</p>
          </div>
        )}

        {sc === 'mandate' && (
          <>
            <div className="tile ap-form">
              <label className="ap-lab" htmlFor="ap-ta">Your rules, in plain English</label>
              <div className="seg" role="group" aria-label="Starter rules">{STARTERS.map(([name, rules]) => <button key={name} type="button" aria-pressed={text === rules} onClick={() => { setText(rules); setCompiled(null); }}>{name}</button>)}</div>
              <small>Examples you can edit. Not investment advice.</small>
              <textarea id="ap-ta" ref={taRef} className="ap-ta" value={text} onChange={(e) => { setText(e.target.value); setCompiled(null); }} spellCheck={false} />
              <button type="button" className="btn main" disabled={!app.ready || !text.trim()} onClick={() => setCompiled(app.compile(text))}>{app.ready ? 'Compile' : 'Loading tokens…'}</button>
            </div>
            {compiled && (
              <div className="tile ap-rules">
                <div className="row" style={{ justifyContent: 'space-between' }}><h3>Compiled rules</h3><span className="pillchip">{compiled.understood.length} accepted, {rejN} rejected</span></div>
                {compiled.understood.map((u) => <div key={u} className="ap-rule"><span><Ic n="check" s={14} /></span>{u}</div>)}
                {compiled.rejected.map((r) => (
                  <div key={r.text} className="ap-rej"><b>Rule rejected</b><em>"{r.text}"</em><p>{r.reason}</p><button type="button" className="btn ghost" onClick={() => taRef.current && taRef.current.focus()}>Edit rule</button></div>
                ))}
              </div>
            )}
            {compiled && !rejN && miss.length > 0 && (
              <div className="tile ap-miss">
                <p><b>Almost there.</b> A mandate must say how much one stock can be and when your agent must ask you. Add what is missing:</p>
                {miss.map((m) => <button key={m.key} type="button" className="btn ghost" onClick={() => addRule(m.add)}>+ {m.add}</button>)}
              </div>
            )}
            <div className="tile blush ap-form">
              <p>{signed ? (app.saved.mandate.delivered ? 'Mandate signed and sent to your agent.' : 'Mandate signed and saved here, but the site could not store it' + (app.saved.mandate.problem ? ': ' + app.saved.mandate.problem : '') + '.') : !compiled ? 'Compile your rules, then confirm.' : miss.length && !rejN ? 'Add the missing rules above, then confirm.' : rejN ? `${rejN} rule${rejN > 1 ? 's' : ''} need${rejN > 1 ? '' : 's'} rewriting before you can confirm.` : 'Confirming asks your wallet for a signature. It costs no gas.'}</p>
              <button type="button" className="btn main" disabled={!compiled || rejN > 0 || miss.length > 0 || Boolean(app.busy)} onClick={() => (app.viewOnly ? setModal(true) : app.confirmMandate(text, compiled.understood))}>{app.busy === 'sign' ? 'Waiting for wallet…' : signed ? 'Sign again' : 'Confirm rules'}</button>
              <Err />
            </div>
            {app.saved.mandate && <div className="tile ap-form"><CheckTrade address={app.saved.address} stocks={stocks} /></div>}
          </>
        )}

        {sc === 'mandate' && <div className="tile ap-form" style={{ marginTop: 12 }}><Hindsight compiled={compiled} stocks={stocks} text={text} /></div>}

        {sc === 'home' && (
          <>
            <div className="grid2">
              <div className="tile stat"><span className="k">Portfolio value</span><b className="v">{money(h ? h.total : d.portfolioTotalUsd)}</b><span className="n">{h ? `${st && st.paperMode ? 'Paper balance. ' : ''}Cash ${money(h.cash)}` : d.portfolioTotalUsd === undefined ? 'No receipts yet' : 'From your latest receipt'}</span></div>
              <div className="tile dark stat"><span className="k">Trades checked</span><b className="v">{d.total}</b><div className="legend"><span><i style={{ background: '#7be0b0' }} />{d.passed} passed</span><span><i style={{ background: '#ff6b7f' }} />{d.blocked} blocked</span><span><i style={{ background: '#ffc86b' }} />{d.waiting} waiting</span></div></div>
            </div>
            <div className={'tile ap-agent ' + app.agent.state} style={{ marginTop: 12 }}><div className="row"><span className="dot" /><div><h3>{agentText(app.agent)[0]}</h3><p>{agentText(app.agent)[1]}</p></div></div></div>
            {offer && (
              <div className="tile ap-offer" style={{ marginTop: 12 }}>
                <h3 style={{ fontSize: 19 }}>Your agent suggests a trade</h3>
                <p>{offer.explain || offer.rationale}</p>
                <button type="button" className="btn main" style={{ marginTop: 12, width: '100%' }} onClick={() => setReviewOpen(true)}>Review trade: {offer.side === 'buy' ? 'Buy' : 'Sell'} {money(offer.amountUsd)} {offer.symbol}</button>
              </div>
            )}
            {h && h.rows.length ? (
              <div className="tile" style={{ marginTop: 12 }}>
                <h3 style={{ fontSize: 19 }}>Positions</h3>
                <ul className="ap-pos">{h.rows.map((r) => (
                  <li key={r.ticker} style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="gl sm"><Mark ticker={r.ticker} size={20} /></span><div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{r.ticker}</b><small style={{ display: 'block' }}>{r.share.toFixed(1)}% of portfolio</small></div><b>{money(r.value)}</b></li>
                ))}</ul>
              </div>
            ) : (
              <div className="tile" style={{ marginTop: 12 }}><div className="row"><span className="gl sm"><Ic n="lock" /></span><div><h3>Positions</h3><p>Your holdings appear here once your agent holds something. Nothing is estimated.</p></div></div></div>
            )}
            <div className="tile" style={{ marginTop: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: 19 }}>Activity</h3>{st && !st.empty && st.mandateVersion !== undefined && <span className="pillchip">Mandate v{st.mandateVersion}</span>}</div>
              {d.items.length === 0 ? <p>No decisions yet. Each decision your agent makes appears here with its signed receipt.</p> : (
                <ul className="feed">{d.items.slice(0, 4).map((it) => (
                  <li key={it.r.seq + it.r.hash}><span className={'gl sm ' + (it.waiting ? 'wait' : it.status === 'Approved' || it.status === 'Swapped' ? '' : 'no')}><Ic n={it.waiting ? 'pulse' : it.status === 'Approved' || it.status === 'Swapped' ? 'check' : 'close'} /></span><div><b>{it.waiting ? 'Escalated' : it.status}</b><p>{it.text}</p></div><time>{since(it.ts)}</time></li>
                ))}</ul>
              )}
              {d.items.length > 0 && <button type="button" className="btn ghost" style={{ marginTop: 12, width: '100%' }} onClick={() => app.go('receipts')}>All receipts</button>}
            </div>
            <div className="tile blush ap-form" style={{ marginTop: 12 }}>
              <div className="ap-bar"><b>Wallet</b><code onClick={() => copy(app.saved.address)} style={{ cursor: 'pointer' }}>{shortAddr(app.saved.address)} · tap to copy</code></div>
              <button type="button" className="btn ghost" onClick={() => app.go('settings')}>Settings and alerts</button>
              <button type="button" className="btn ghost" onClick={() => { if (window.confirm('Disconnect this wallet? Your setup on this device will be cleared.')) app.disconnect(); }}>Disconnect wallet</button>
            </div>
          </>
        )}

        {sc === 'settings' && <Settings phone app={app} halted={app.halted} onHalt={() => { if (app.halted ? window.confirm('Resume trading? You will sign with your wallet.') : window.confirm('Halt all trading? Your agent stops proposing trades and open offers are cancelled. Only you can resume, with your wallet signature.')) app.haltAction(app.halted ? 'resume' : 'halt'); }} />}

        {sc === 'receipts' && <Receipts items={d.items} all={rec?.receipts ?? []} onBack={() => app.go('home')} />}

        {sc === 'search' && <Search phone stocks={stocks} pick={pick} setPick={setPick} tf={tf} setTf={setTf} cd={cd} copy={copy} />}
        {sc === 'live' && (
          <>
            <div className="tile" style={{ paddingBottom: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: 19 }}>Watchlist</h3>
                <div className="seg" role="group" aria-label="Filter watchlist">{['All', 'Held', 'Movers'].map((f) => <button key={f} type="button" aria-pressed={tab === f} onClick={() => setTab(f)}>{f}</button>)}</div>
              </div>
              <ul className="wl">
                {!sd ? <li className="empty"><span className="gl sm"><Ic n="clock" /></span><div><b>Loading live prices…</b></div></li>
                  : tab === 'Held' && !rows.length ? <li className="empty"><span className="gl sm"><Ic n="lock" /></span><div><b>No positions yet</b></div></li>
                  : rows.map((s) => {
                    const down = s.change24h < 0;
                    return (
                      <li key={s.ticker}>
                        <span className="gl"><Mark ticker={s.ticker} size={22} /></span>
                        <div style={{ minWidth: 0 }}><b>{s.ticker}</b><span className="nm">{String(s.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</span><span className="gp">Price gap {Number.isFinite(s.gapPct) ? pct(s.gapPct) : '—'}</span></div>
                        <span className="sp" />
                        <div className="px"><b>{money(s.dexPrice ?? s.refPrice)}</b>{Number.isFinite(s.change24h) && <span className="delta"><s className={down ? '' : 'up'}>{down ? '▼' : '▲'}</s>{Math.abs(s.change24h).toFixed(1)}%</span>}</div>
                      </li>
                    );
                  })}
              </ul>
            </div>
            <div className="sh"><div><h2>Market tape</h2><p className="sub">Large trades on Base</p></div></div>
            <div className="tile"><ul className="feed">
              {(tape?.trades ?? []).slice(0, 5).map((t) => (
                <li key={t.tx ?? t.time + t.ticker}><span className="gl sm"><Mark ticker={t.ticker} size={20} /></span><div><b>{t.ticker} {t.side}</b><p>{compactUsd(t.usd)}{t.venue ? `, ${t.venue}` : ''}</p></div><time>{since(t.time)}</time></li>
              ))}
              {!(tape?.trades ?? []).length && <li className="none"><p>{tape ? 'No large trades right now' : 'Loading…'}</p></li>}
            </ul></div>
          </>
        )}

        {stepNo > 0 && (
          <div className="tile ap-steps" style={{ marginTop: 12 }}>
            <h3>Your setup</h3>
            <ol>{STEPS.map(([id, label], i) => <li key={id} className={app.done[i] ? 'done' : i === app.firstOpen ? 'cur' : ''}><span>{app.done[i] ? <Ic n="check" s={14} /> : i + 1}</span>{label}</li>)}</ol>
            <div className="ap-chips">{CHIPS.map((c) => <em key={c}>{c}</em>)}</div>
          </div>
        )}
        {stepNo > 1 && <button type="button" className="lnk" style={{ margin: '14px 4px 0' }} onClick={app.back}>Back</button>}
        {sc !== 'mandate' && <Err />}
        <p className="foot">Not investment advice</p>
      </div>

      {reviewOpen && offer && createPortal(<ReviewSheet Ic={Ic} app={app} offer={offer} setModal={setModal} onClose={() => setReviewOpen(false)} />, document.querySelector('.phone, .wide') || document.body)}
      {modal && createPortal(
        <div className="ap-over" role="dialog" aria-modal="true" aria-label="Connect wallet" onClick={() => setModal(false)}>
          <div className="ap-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <div className="row" style={{ justifyContent: 'space-between' }}><div><h2>Connect wallet</h2><p className="sub">Choose how you want to sign in</p></div><button type="button" className="iconbtn ap-x" aria-label="Close" onClick={() => setModal(false)}><Ic n="close" /></button></div>
            <div className="ap-opts">
              {OPTS.map(([k, t, s, ic, rec2]) => (
                <button key={k} type="button" className={'ap-opt' + (rec2 ? ' rec' : '')} disabled={Boolean(app.busy)} onClick={() => pickWallet(k)}>
                  <span className="gl sm"><Ic n={ic} /></span><span className="t"><b>{t}</b><small>{app.busy === k ? 'Waiting for your wallet…' : s}</small></span>{rec2 && <em>Recommended</em>}
                </button>
              ))}
            </div>
            <button type="button" className="ap-paste" onClick={() => setAddrOpen(!addrOpen)}>Paste your wallet address (view only)</button>
            {addrOpen && (
              <div className="ap-addrin">
                <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="0x…" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Wallet address" />
                <button type="button" className="btn main" onClick={() => { if (app.useAddress(addr)) setModal(false); }}>Use address</button>
                <p>View only. To sign or swap, connect your wallet instead.</p>
              </div>
            )}
            <Err />
            <p className="ap-note"><Ic n="shield" s={18} /><span><b>Connecting is read-only.</b> Metraxia cannot move your funds without your signature and the limits you set.</span></p>
          </div>
        </div>,
        document.querySelector('.phone, .wide') || document.body,
      )}
    </section>
  );
}
