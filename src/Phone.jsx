import React, { useEffect, useRef, useState } from 'react';
import './phone.css';
import { CHECKS, CHECK_COUNT } from './checks.js';
import { ago, compactUsd, describe, money, pct, useEngineState, useReceipts, useStocks, useTape } from './data.js';
import { Mark, useRoute } from './ui.jsx';
import AppPhone from './app/AppPhone.jsx';

/* ---------- icons ---------- */
const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M7 17L17 7M8 7h9v9"/>',
  down: '<path d="M7 7l10 10M17 8v9H8"/>',
  home: '<path d="M3 11l9-8 9 8M5 9.5V20h5v-6h4v6h5V9.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bot: '<rect x="5" y="8" width="14" height="11" rx="4"/><path d="M12 4v4M9.5 13v1.5M14.5 13v1.5M2.5 12.5v3M21.5 12.5v3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  drop: '<path d="M12 3s6 6 6 10.5A6 6 0 0 1 6 13.5C6 9 12 3 12 3z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.6 1.6 0 0 1 0 3.2h-3a1.6 1.6 0 0 0 0 3.2h4.2"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  gap: '<path d="M8 4v16M5 7l3-3 3 3M16 20V4M13 17l3 3 3-3"/>',
  scale: '<path d="M12 4v16M7 20h10M5 8h14"/><path d="M5 8l-2.5 6a2.7 2.7 0 0 0 5 0zM19 8l-2.5 6a2.7 2.7 0 0 0 5 0z"/>',
  pen: '<path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
};
function Ic({ n, s = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[n] }} />
  );
}

function Brand({ id }) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <defs><linearGradient id={'mg' + id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff8a5c" /><stop offset="1" stopColor="#b5306e" /></linearGradient></defs>
      <circle cx="14" cy="14" r="14" fill={`url(#mg${id})`} />
      <path d="M8 19v-9.5l6 6 6-6V19" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- page header texture ---------- */
const WAVES = Array.from({ length: 10 }, (_, i) => {
  const y = 30 + i * 26;
  return (
    <path key={i} d={`M-10 ${y} C 90 ${y - 34 + i * 3}, 170 ${y + 46}, 260 ${y + 8} S 380 ${y - 26}, 410 ${y + 10}`} fill="none" stroke={`rgba(255,220,236,${(0.05 + i * 0.008).toFixed(3)})`} strokeWidth="1.2" />
  );
});
const CUTS = {
  overview: 'M0 58V30C60 4 118 6 188 28S322 56 390 22V58Z',
  how: 'M0 58V34C70 6 130 2 198 24S330 58 390 18V58Z',
  live: 'M0 58V26C64 2 126 10 194 32S326 54 390 26V58Z',
  safety: 'M0 58V30C70 8 132 10 200 30S328 52 390 16V58Z',
};
function Hero({ cut, children }) {
  return (
    <div className="hero">
      <svg className="waves" viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden="true">{WAVES}</svg>
      {children}
      <svg className="cut" viewBox="0 0 390 58" preserveAspectRatio="none" aria-hidden="true"><path style={{ fill: 'var(--paper)' }} d={cut} /></svg>
    </div>
  );
}

/* ---------- helpers ---------- */
function navigate(path) {
  if (window.location.pathname !== path) window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
function initialTheme() {
  try {
    const s = window.localStorage.getItem('mx-theme');
    if (s === 'light' || s === 'dark') return s;
  } catch (e) { /* ignore */ }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function Spark({ points }) {
  if (!Array.isArray(points) || points.length < 2) return <span className="sp">—</span>;
  const w = 54, h = 24;
  const mn = Math.min(...points), mx = Math.max(...points);
  const pts = points.map((v, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg className="sp" viewBox={`0 0 ${w} ${h}`} width={w} height={h} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points={pts} /></svg>
  );
}
const agoText = (ts) => { const a = ago(ts); return a === '' ? '' : a === 'Now' ? 'just now' : a + ' ago'; };

/* ---------- content from your design ---------- */
const STEPS = [
  ['doc', 'Write your mandate', 'Say your rules in plain English. Metraxia shows them back as structured rules, and nothing is active until you confirm.'],
  ['spark', 'Agent proposes', 'It researches the market, proposes trades with a reason, and rebalances on your schedule.'],
  ['shield', 'Engine checks', `Plain code, not the AI model, runs ${CHECK_COUNT} checks. Block always wins, and it fails closed.`],
  ['link', 'Signed receipt', 'Approved trades run through your smart account. Every decision gets a signed record you can verify.'],
];
const ENG = [
  ['coin', 'Real tokens only', 'Trades only use token addresses you allowed'],
  ['scale', 'Multiplier-aware caps', 'Position limits stay true after splits and dividends'],
  ['pause', 'Corporate actions', 'Paused while a split or dividend is in progress'],
  ['clock', 'Fresh prices', 'Stale reference prices are caught, even off-hours'],
  ['gap', 'Price gap', 'Blocks trades when market and reference prices drift apart'],
  ['drop', 'Pool depth', 'Order size is checked against liquidity and slippage'],
];
const CTL = [
  ['pen', 'Your signature on big trades', 'Over-limit trades wait for you, tied to that exact trade'],
  ['close', 'The agent cannot approve itself', 'It can propose, but never sign or release a trade'],
  ['clock', 'Silence means no', 'An approval nobody answers expires as a block'],
  ['power', 'One tap kill switch', 'Halt all trading at any time'],
];
const PR = [
  ['close', 'The agent cannot approve itself', 'The agent proposes. Only code decides, and only your signature releases a trade over your limit.'],
  ['lock', 'Metraxia never holds your funds', 'Trades run through your own smart account. Connecting is read-only and nothing moves without your signature and the limits you set.'],
  ['clock', 'Silence means no', 'An approval request that nobody answers expires as a block, so a trade never waits open.'],
  ['link', 'Every decision leaves a receipt', 'Each decision is signed and chained to the one before, so a changed or missing receipt is detectable.'],
];

/* ---------- screens ---------- */
function Overview({ go, d, halted }) {
  const top = d.items[0];
  const i = top?.r?.inputs;
  const t = i?.token;
  const gap = t && t.refPrice && Number.isFinite(t.dexPrice) ? (Math.abs(t.dexPrice - t.refPrice) / t.refPrice) * 100 : undefined;
  const refAge = t && Number.isFinite(t.refUpdatedAt) && Number.isFinite(top.ts) ? ago(t.refUpdatedAt, top.ts) : '';
  const body = !top ? 'Run the engine and its first decision appears here, with a signed receipt.'
    : top.waiting ? 'Only your signature on this exact trade releases it. Unsigned, it expires as a block.'
    : top.status === 'Approved' ? `All ${top.r.checks?.length ?? CHECK_COUNT} checks passed. A signed receipt was recorded.`
    : top.reason;
  const label = !top ? 'Waiting for the first decision' : top.waiting ? 'Escalated to you' : top.status;
  const icon = top && !top.waiting && top.status === 'Blocked' ? 'close' : top?.waiting ? 'pulse' : 'check';
  return (
    <section className="screen" aria-label="Overview">
      <Hero cut={CUTS.overview}>
        <span className="chip"><span className="dot" />{halted ? 'Trading halted' : 'Live now, 24/7 on Base'}</span>
        <h1 className="h1 xl">Autonomy inside rules</h1>
        <p className="lede">Metraxia is an AI agent that manages your tokenized stock portfolio on Base. You write the rules, and an independent engine checks every trade before it runs.</p>
        <button type="button" className="cta" onClick={() => go('/app')}>Launch app <span className="ci"><Ic n="up" s={18} /></span></button>
      </Hero>
      <div className="body">
        <div className="bento">
          <div className="tile dark checks">
            <div className="big">{CHECK_COUNT}</div>
            <div className="lab">Checks per trade</div>
            <h3>Your rules, enforced</h3>
            <p>Code checks every trade before it runs, not the model. If a check fails, the trade does not execute.</p>
          </div>
          <div className="tile blush chart">
            <h3>Checked before it runs</h3>
            <svg viewBox="0 0 140 130" aria-hidden="true">
              <g fill="#2a0b1d">
                <rect x="3" y="78" width="11" height="50" rx="4" /><rect x="18" y="52" width="11" height="76" rx="4" />
                <rect x="33" y="88" width="11" height="40" rx="4" /><rect x="48" y="34" width="11" height="94" rx="4" />
                <rect x="63" y="70" width="11" height="58" rx="4" /><rect x="78" y="18" width="11" height="110" rx="4" />
                <rect x="93" y="82" width="11" height="46" rx="4" /><rect x="108" y="46" width="11" height="82" rx="4" />
                <rect x="123" y="60" width="11" height="68" rx="4" />
              </g>
              <path d="M8 62 L23 38 L38 74 L53 24 L68 56 L83 10 L98 66 L113 34 L128 46" fill="none" stroke="#ff6b3d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        <div className="tile" style={{ marginTop: 12 }}>
          <div className="row">
            <span className="gl sm"><Ic n={icon} /></span>
            <div><h3>{top ? top.what : 'No trades yet'}</h3><p className="mut" style={{ marginTop: 2 }}>{label}</p></div>
          </div>
          <p>{body}</p>
          <div className="mini3">
            <div><span>Ref age</span><b>{refAge ? (refAge === 'Now' ? 'Just now' : refAge) : '—'}</b></div>
            <div><span>Pool</span><b>{t?.poolDepthUsd ? compactUsd(t.poolDepthUsd) : '—'}</b></div>
            <div><span>Price gap</span><b>{gap !== undefined ? pct(gap, 2) : '—'}</b></div>
          </div>
          <div className="acts">
            <button type="button" className="act on" aria-disabled="true"><i><Ic n="check" /></i>Approve</button>
            <button type="button" className="act" aria-disabled="true"><i><Ic n="close" /></i>Block</button>
            {top
              ? <button type="button" className="act" onClick={() => go('/safety', 'receipt-chain')}><i><Ic n="doc" /></i>Receipt</button>
              : <button type="button" className="act" aria-disabled="true"><i><Ic n="doc" /></i>Receipt</button>}
          </div>
        </div>
        <p className="foot">Not investment advice</p>
      </div>
    </section>
  );
}

function HowItWorks({ go }) {
  return (
    <section className="screen" aria-label="How it works">
      <Hero cut={CUTS.how}>
        <span className="chip"><Ic n="shield" s={16} />Nothing runs until you confirm</span>
        <h1 className="h1 lg">How Metraxia works</h1>
        <p className="lede">One pipeline, from your rules to a signed receipt for every trade</p>
      </Hero>
      <div className="body">
        <ol className="tl">
          {STEPS.map(([ic, title, text], n) => (
            <li key={title} className={n === 2 ? 'hot' : ''}>
              <span className="num">{n + 1}</span>
              <div className={'tile' + (n === 2 ? ' dark' : '')}><div className="row"><span className="gl sm"><Ic n={ic} /></span><div><h3>{title}</h3><p>{text}</p></div></div></div>
            </li>
          ))}
        </ol>

        <div className="sh"><div><h2>What the engine checks</h2><p className="sub">Every trade runs all {CHECK_COUNT} checks</p></div><button type="button" className="lnk" onClick={() => go('/safety', 'checks14')}>See the full list</button></div>
        <div className="grid2">
          {ENG.map(([ic, t, dsc]) => <div key={t} className="tile eng"><span className="gl sm"><Ic n={ic} /></span><h3>{t}</h3><p>{dsc}</p></div>)}
        </div>

        <div className="sh"><h2>You stay in control</h2></div>
        <div className="tile dark"><ul className="rows">
          {CTL.map(([ic, t, dsc]) => <li key={t}><span className="gl"><Ic n={ic} /></span><div><h3 style={{ fontSize: 15 }}>{t}</h3><p>{dsc}</p></div></li>)}
        </ul></div>

        <div className="tile blush" style={{ marginTop: 18, display: 'grid', gap: 14 }}>
          <div><h3 style={{ fontSize: 18 }}>See it working</h3><p className="mut">Launch the app to watch trades get checked live</p></div>
          <button type="button" className="cta plain" style={{ marginTop: 0, justifySelf: 'start' }} onClick={() => go('/app')}>Launch app</button>
        </div>
        <p className="foot">Not investment advice</p>
      </div>
    </section>
  );
}

function LiveActivity({ sd, d, tape }) {
  const [tab, setTab] = useState('All');
  const stocks = sd?.stocks ?? [];
  const px = (s) => s.dexPrice ?? s.refPrice;
  let rows = stocks;
  if (tab === 'Movers') rows = [...stocks].sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0)).slice(0, 3);
  if (tab === 'Held') rows = [];
  const open = sd?.marketOpen;
  const trades = tape?.trades ?? [];
  return (
    <section className="screen" aria-label="Live activity">
      <Hero cut={CUTS.live}>
        <h1 className="h1 lg" style={{ marginTop: 0 }}>Live activity</h1>
        <p className="lede">What you see inside the app, from real prices and your engine's receipts</p>
        <div className="chips" style={{ marginTop: 18 }}>
          <span className="chip"><span className="dot" />Agent watching {stocks.length || '—'} stocks</span>
          <span className="chip"><Ic n="moon" s={15} />Off-hours limits on</span>
        </div>
      </Hero>
      <div className="body">
        <div className="grid2">
          <div className="tile stat"><span className="k">Portfolio value</span><b className="v">{money(d.portfolioTotalUsd)}</b><span className="n">{d.portfolioTotalUsd === undefined ? 'No receipts yet' : 'From your latest receipt'}</span></div>
          <div className="tile dark stat"><span className="k">Trades checked today</span><b className="v">{d.total}</b>
            <div className="legend"><span><i style={{ background: '#7be0b0' }} />{d.passed} passed</span><span><i style={{ background: '#ff6b7f' }} />{d.blocked} blocked</span><span><i style={{ background: '#ffc86b' }} />{d.waiting} waiting</span></div></div>
          <div className="tile blush stat"><span className="k">US market</span><b className="v">{open && <i className="dot" />}{sd ? (open ? 'Open' : 'Closed') : '—'}</b><span className="n">{sd ? (open ? 'Regular hours' : `Reopens ${sd.nextOpenLabel}. Reference price frozen.`) : ''}</span></div>
          <div className="tile stat"><span className="k">Biggest position</span><b className="v">—</b><span className="n">Shown once your engine reports positions</span></div>
        </div>

        <div className="tile" style={{ marginTop: 12, paddingBottom: 8 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ fontSize: 19 }}>Watchlist</h3>
            <div className="seg" role="group" aria-label="Filter watchlist">
              {['All', 'Held', 'Movers'].map((f) => <button key={f} type="button" aria-pressed={tab === f} onClick={() => setTab(f)}>{f}</button>)}
            </div>
          </div>
          <ul className="wl">
            {!sd ? (
              <li className="empty"><span className="gl sm"><Ic n="clock" /></span><div><b>Loading live prices…</b></div></li>
            ) : tab === 'Held' ? (
              <li className="empty"><span className="gl sm"><Ic n="lock" /></span><div><b>No positions yet</b><span className="nm" style={{ whiteSpace: 'normal', marginTop: 2 }}>Shown once your engine reports positions.</span></div></li>
            ) : rows.length === 0 ? (
              <li className="empty"><span className="gl sm"><Ic n="info" /></span><div><b>No stocks found</b></div></li>
            ) : rows.map((s) => {
              const down = s.change24h < 0;
              return (
                <li key={s.ticker}>
                  <span className="gl"><Mark ticker={s.ticker} size={22} /></span>
                  <div style={{ minWidth: 0 }}>
                    <b>{s.ticker}</b>
                    <span className="nm">{String(s.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</span>
                    <span className="gp">Price gap {Number.isFinite(s.gapPct) ? pct(s.gapPct) : '—'}</span>
                  </div>
                  <Spark points={s.trend} />
                  <div className="px">
                    <b>{money(px(s))}</b>
                    {Number.isFinite(s.change24h) && <span className="delta"><s className={down ? '' : 'up'}>{down ? '▼' : '▲'}</s>{Math.abs(s.change24h).toFixed(1)}%</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="tile" style={{ marginTop: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: 19 }}>Agent activity</h3><span className="pillchip"><span className="dot" />Live</span></div>
          {d.items.length === 0 ? (
            <div className="row" style={{ marginTop: 16, alignItems: 'flex-start' }}><span className="gl sm"><Ic n="bot" /></span>
              <div><h3 style={{ fontSize: 15 }}>No decisions yet</h3><p style={{ marginTop: 3 }}>When your engine runs, each decision and its signed receipt appears here.</p></div></div>
          ) : (
            <ul className="feed">
              {d.items.slice(0, 4).map((it) => (
                <li key={it.r.seq + it.r.hash}>
                  <span className={'gl sm ' + (it.waiting ? 'wait' : it.status === 'Approved' ? '' : 'no')}><Ic n={it.waiting ? 'pulse' : it.status === 'Approved' ? 'check' : 'close'} /></span>
                  <div><b>{it.waiting ? 'Escalated' : it.status}</b><p>{it.text}</p></div>
                  <time>{ago(it.ts)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="sh"><div><h2>Market tape</h2><p className="sub">Large trades on Base</p></div></div>
        {trades.length === 0 ? (
          <div className="tile"><p style={{ marginTop: 0 }}>{tape ? 'No large trades right now' : 'Loading…'}</p></div>
        ) : (
          <div className="tape">
            {trades.slice(0, 8).map((t) => {
              const sell = String(t.side).toLowerCase() === 'sell';
              return (
                <div key={t.tx ?? t.time + t.ticker} className={'tile ' + (sell ? 'sell' : 'buy')}>
                  <span className="tr"><Ic n={sell ? 'down' : 'up'} s={20} /></span>
                  <div><b>{t.ticker} {t.side} {compactUsd(t.usd)}</b><span>{t.venue}{t.venue ? ', ' : ''}{agoText(t.time)}</span></div>
                </div>
              );
            })}
          </div>
        )}
        <p className="foot" style={{ marginTop: 6 }}>Not investment advice</p>
      </div>
    </section>
  );
}

function Safety({ d, st, halted, onKill }) {
  const status = halted === undefined ? 'Status unknown' : halted ? 'Trading halted' : 'Trading active';
  const live = st && !st.empty;
  return (
    <section className="screen" aria-label="Safety">
      <Hero cut={CUTS.safety}>
        <span className="chip"><span className={'dot' + (halted === undefined ? ' off' : '')} />{status}</span>
        <h1 className="h1 lg">Safety</h1>
        <p className="lede">How Metraxia keeps the agent inside your rules</p>
      </Hero>
      <div className="body">
        <div className="stack">
          <div className="tile dark pr wide"><span className="gl"><Ic n="shield" /></span><h3>Block always wins</h3><p>If any check blocks, the trade does not run. An escalation can never override a block, and a check that errors counts as a block.</p></div>
          <div className="grid2">
            {PR.map(([ic, t, dsc]) => <div key={t} className="tile pr"><span className="gl sm"><Ic n={ic} /></span><h3>{t}</h3><p>{dsc}</p></div>)}
          </div>
          <div className="tile blush pr wide"><span className="gl"><Ic n="power" /></span><h3>One tap kill switch</h3><p>Halt all trading at any time. Only your signature can turn it back on.</p>
            <button type="button" className="killbtn" onClick={onKill}><span style={{ display: 'grid', placeItems: 'center' }}><Ic n="power" s={20} /></span>Halt all trading</button></div>
        </div>

        <div className="sh" id="checks14"><div><h2>The {CHECK_COUNT} checks on every trade</h2></div></div>
        <div className="tile"><ol className="chk">
          {CHECKS.map(([id, name, text], n) => <li key={id}><span className="nb">{n + 1}</span><div><b>{name}</b><span className="d">{text}</span></div></li>)}
        </ol></div>

        <div className="tile dark" id="receipt-chain" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: 19 }}>Receipt chain</h3><span className="gl sm"><Ic n="link" /></span></div>
          <div className="rc">
            <div><span className="k">Receipts recorded</span><b>{d.count || 0}</b></div>
            <div><span className="k">Latest receipt</span><b>{d.lastHash ? d.lastHash.slice(0, 10) + '…' : 'None yet'}</b></div>
            <div><span className="k">Mode</span><b>{live ? (st.paperMode ? 'Paper' : 'Live') : '—'}</b></div>
            <div><span className="k">Mandate version</span><b>{live && st.mandateVersion !== undefined ? 'v' + st.mandateVersion : '—'}</b></div>
          </div>
          <p className="verify">Verify a chain yourself with <code>npm run verify</code> in the engine project.</p>
        </div>

        <div className="stack" style={{ marginTop: 14 }}>
          <div className="tile legal" id="privacy"><span className="gl sm"><Ic n="eye" /></span><div><h3>Privacy policy</h3><p>Connecting a wallet shares only your public address. Metraxia does not ask for your seed phrase or private keys, and the receipts shown here contain no personal data.</p></div></div>
          <div className="tile legal" id="terms"><span className="gl sm"><Ic n="doc" /></span><div><h3>Terms</h3><p>Tokenized stocks on Base are only available to people in eligible jurisdictions outside the US. Trading stays blocked until you confirm your region.</p></div></div>
          <div className="tile blush legal"><span className="gl sm"><Ic n="info" /></span><div><h3>Not investment advice</h3><p>Metraxia is software that follows rules you set. It does not give investment advice, and any trade can lose money.</p></div></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- the phone shell ---------- */
const ROUTES = { '/': 'overview', '/how-it-works': 'how-it-works', '/live-activity': 'live-activity', '/safety': 'safety' };
const PATH_OF = { overview: '/', 'how-it-works': '/how-it-works', 'live-activity': '/live-activity', safety: '/safety', app: '/app' };

export default function Phone() {
  const route = useRoute().replace(/\/+$/, '') || '/';
  const screen = route.startsWith('/app') ? 'app' : ROUTES[route] ?? 'overview';
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const [tick, setTick] = useState(0);
  const scroller = useRef(null);
  const drawerRef = useRef(null);
  const sheetRef = useRef(null);
  const closeRef = useRef(null);
  const anchor = useRef(null);

  const { data: sd } = useStocks();
  const { data: rec } = useReceipts();
  const { data: tape } = useTape();
  const { data: st } = useEngineState();
  const d = describe(rec?.receipts ?? []);
  const halted = st && !st.empty ? st.halted : undefined;
  const isHalted = halted === true;

  const go = (path, anchorId) => {
    anchor.current = anchorId || null;
    setDrawer(false);
    navigate(path);
    setTick((n) => n + 1);
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const id = anchor.current;
    anchor.current = null;
    const target = id ? document.getElementById(id) : null;
    el.scrollTo({ top: target ? target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 84 : 0 });
  }, [screen, tick]);

  useEffect(() => { if (drawerRef.current) drawerRef.current.inert = !drawer; if (drawer && closeRef.current) closeRef.current.focus(); }, [drawer]);
  useEffect(() => { if (sheetRef.current) sheetRef.current.inert = !sheet; }, [sheet]);
  useEffect(() => {
    const on = (e) => { if (e.key === 'Escape') { setDrawer(false); setSheet(false); } };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);
  useEffect(() => { try { window.localStorage.setItem('mx-theme', theme); } catch (e) { /* ignore */ } }, [theme]);

  const openKill = () => { setDrawer(false); setSheet(true); };
  const goFromSheet = (path) => { setSheet(false); go(path); };

  const TABS = [['overview', 'Overview', 'home'], ['how-it-works', 'How it works', 'grid']];
  const TABS2 = [['live-activity', 'Live', 'pulse'], ['safety', 'Safety', 'shield']];
  const tab = ([id, label, ic]) => (
    <button key={id} type="button" className="tab" aria-current={screen === id ? 'page' : undefined} onClick={() => go(PATH_OF[id])}><span className="ic"><Ic n={ic} s={21} /></span>{label}</button>
  );
  const NAV = [['overview', 'Overview', 'home'], ['how-it-works', 'How it works', 'grid'], ['live-activity', 'Live activity', 'pulse'], ['safety', 'Safety', 'shield']];

  return (
    <div className="stage" data-theme={theme}>
      <div className={'phone' + (isHalted ? ' halted' : '') + (drawer ? ' drawer-open' : '') + (sheet ? ' sheet-open' : '')}>
        <header className="topbar">
          <button type="button" className="iconbtn" aria-label="Open menu" aria-expanded={drawer} aria-controls="mx-drawer" onClick={() => setDrawer(true)}><Ic n="menu" /></button>
          <button type="button" className="brand" aria-label="Metraxia, go to overview" onClick={() => go('/')}><Brand id="a" />Metraxia</button>
          <button type="button" className="launch" onClick={() => go('/app')}>Launch app <Ic n="up" s={16} /></button>
        </header>

        <main className="scroll" ref={scroller}>
          {screen === 'overview' && <Overview key="o" go={go} d={d} halted={isHalted} />}
          {screen === 'how-it-works' && <HowItWorks key="h" go={go} />}
          {screen === 'live-activity' && <LiveActivity key="l" sd={sd} d={d} tape={tape} />}
          {screen === 'safety' && <Safety key="s" d={d} st={st} halted={halted} onKill={openKill} />}
          {screen === 'app' && <AppPhone key="a" kit={{ Ic, Hero, CUTS }} go={go} sd={sd} rec={rec} tape={tape} st={st} />}
        </main>

        <nav className="dock" aria-label="Main">
          {TABS.map(tab)}
          <button type="button" className="fab" aria-label="Launch app" aria-current={screen === 'app' ? 'page' : undefined} onClick={() => go('/app')}><Ic n="up" s={26} /></button>
          {TABS2.map(tab)}
        </nav>

        <div className="scrim" onClick={() => { setDrawer(false); setSheet(false); }} />

        <aside className="drawer" id="mx-drawer" aria-label="Menu" ref={drawerRef}>
          <div className="dhead">
            <div className="brand"><Brand id="b" />Metraxia</div>
            <button type="button" className="iconbtn" aria-label="Close menu" ref={closeRef} onClick={() => setDrawer(false)}><Ic n="close" /></button>
          </div>
          <span className="chip" style={{ alignSelf: 'flex-start', margin: '2px 0 6px' }}><span className="dot" />{isHalted ? 'Trading halted' : 'Live now, 24/7 on Base'}</span>
          {NAV.map(([id, label, ic]) => (
            <button key={id} type="button" className="navrow" aria-current={screen === id ? 'page' : undefined} onClick={() => go(PATH_OF[id])}><span className="ic"><Ic n={ic} /></span>{label}<span className="chev"><Ic n="chev" s={18} /></span></button>
          ))}
          <button type="button" className="navrow soft" onClick={() => go('/how-it-works')}><span className="ic"><Ic n="doc" /></span>Docs<span className="chev" style={{ background: 'none' }}><Ic n="ext" s={18} /></span></button>
          <button type="button" className="navrow soft" aria-disabled="true"><span className="ic"><Ic n="bot" /></span>Help chat</button>
          <button type="button" className="cta" onClick={() => go('/app')}>Launch app <span className="ci"><Ic n="up" s={18} /></span></button>
          <div className="dgrow" />
          <button type="button" className="killrow" onClick={openKill}>
            <span className="ic"><Ic n="power" /></span>
            <span>{isHalted ? <>Trading halted<small>Only your signature turns it back on</small></> : <>Kill switch<small>Halt all trading</small></>}</span>
          </button>
          <div className="dfoot">
            <div className="links"><button type="button" className="l" onClick={() => go('/safety', 'privacy')}>Privacy policy</button><button type="button" className="l" onClick={() => go('/safety', 'terms')}>Terms</button></div>
            <div className="themes" role="group" aria-label="Theme">
              <button type="button" aria-label="Light theme" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Ic n="sun" s={17} /></button>
              <button type="button" aria-label="Dark theme" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Ic n="moon" s={17} /></button>
            </div>
          </div>
          <p className="dnote">Not investment advice</p>
        </aside>

        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mx-sheet-title" ref={sheetRef}>
          <div className="grab" />
          <div className="big"><Ic n="power" s={26} /></div>
          <h2 id="mx-sheet-title">{isHalted ? 'Trading halted' : 'Kill switch'}</h2>
          <p>{isHalted ? 'All trading is off. Only your signature can turn it back on.' : "Halting from this site isn't connected yet. It arrives with the app screens."}</p>
          <div className="btns">
            <button type="button" className="btn main" onClick={() => goFromSheet('/app')}>{isHalted ? 'Resume with signature' : 'Open app'}</button>
            <button type="button" className="btn ghost" onClick={() => setSheet(false)}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
