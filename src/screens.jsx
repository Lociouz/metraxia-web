import React, { useState } from 'react';
import { CHECKS, CHECK_COUNT } from './checks.js';
import { ago, compactUsd, money, pct } from './data.js';
import { Mark } from './ui.jsx';
import { CTL, ENG, Hero, Ic, PR, STEPS, Spark, agoText } from './phoneKit.jsx';

function Foot({ ctx }) {
  if (!ctx || !ctx.wide) return <p className="foot">Not investment advice</p>;
  return (
    <footer className="foot">
      <div className="pills">
        <button type="button" className="pill" onClick={() => ctx.go('/safety', 'privacy')}><Ic n="eye" s={20} />Privacy policy</button>
        <button type="button" className="pill" onClick={() => ctx.go('/safety', 'terms')}>Terms</button>
        <button type="button" className="pill kill" onClick={ctx.onKill}><Ic n="power" s={20} />Kill switch</button>
      </div>
      <span className="ni">Not investment advice</span>
    </footer>
  );
}

export function Overview({ go, d, halted, ctx }) {
  const wide = Boolean(ctx && ctx.wide);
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
    <section className={'screen' + (wide ? ' on' : '')} aria-label="Overview">
      <Hero k="overview" wide={wide} brand={ctx && ctx.brand}>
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
        <Foot ctx={ctx} />
      </div>
    </section>
  );
}

export function HowItWorks({ go, ctx }) {
  const wide = Boolean(ctx && ctx.wide);
  return (
    <section className={'screen' + (wide ? ' on' : '')} aria-label="How it works">
      <Hero k="how" wide={wide} brand={ctx && ctx.brand}>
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
        {wide ? (
          <div className="tile dark"><div className="rows2">
            {CTL.map(([ic, t, dsc]) => <div key={t}><span className="gl"><Ic n={ic} /></span><h3>{t}</h3><p>{dsc}</p></div>)}
          </div></div>
        ) : (
          <div className="tile dark"><ul className="rows">
            {CTL.map(([ic, t, dsc]) => <li key={t}><span className="gl"><Ic n={ic} /></span><div><h3 style={{ fontSize: 15 }}>{t}</h3><p>{dsc}</p></div></li>)}
          </ul></div>
        )}

        <div className={'tile blush' + (wide ? ' cta-tile' : '')} style={wide ? { marginTop: 34 } : { marginTop: 18, display: 'grid', gap: 14 }}>
          <div><h3 style={wide ? undefined : { fontSize: 18 }}>See it working</h3><p className="mut">Launch the app to watch trades get checked live</p></div>
          <button type="button" className="cta plain" style={wide ? undefined : { marginTop: 0, justifySelf: 'start' }} onClick={() => go('/app')}>Launch app</button>
        </div>
        <Foot ctx={ctx} />
      </div>
    </section>
  );
}

export function LiveActivity({ sd, d, tape, ctx }) {
  const wide = Boolean(ctx && ctx.wide);
  const [tab, setTab] = useState('All');
  const stocks = sd?.stocks ?? [];
  const px = (s) => s.dexPrice ?? s.refPrice;
  let rows = stocks;
  if (tab === 'Movers') rows = [...stocks].sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0)).slice(0, 3);
  if (tab === 'Held') rows = [];
  const open = sd?.marketOpen;
  const trades = tape?.trades ?? [];
  return (
    <section className={'screen' + (wide ? ' on' : '')} aria-label="Live activity">
      <Hero k="live" wide={wide} brand={ctx && ctx.brand}>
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
          {wide && <div className="wl-h"><span>Stock</span><span>Price</span><span>24h</span><span>Trend</span><span style={{ textAlign: 'right' }}>Price gap</span></div>}
          <ul className="wl">
            {!sd ? (
              <li className="empty"><span className="gl sm"><Ic n="clock" /></span><div><b>Loading live prices…</b></div></li>
            ) : tab === 'Held' ? (
              <li className="empty"><span className="gl sm"><Ic n="lock" /></span><div><b>No positions yet</b><span className="nm" style={{ whiteSpace: 'normal', marginTop: 2 }}>Shown once your engine reports positions.</span></div></li>
            ) : rows.length === 0 ? (
              <li className="empty"><span className="gl sm"><Ic n="info" /></span><div><b>No stocks found</b></div></li>
            ) : rows.map((s) => {
              const down = s.change24h < 0;
              if (wide) {
                return (
                  <li key={s.ticker}>
                    <div className="stk"><span className="gl"><Mark ticker={s.ticker} size={34} /></span><div><b>{s.ticker}</b><span className="nm">{String(s.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</span></div></div>
                    <b className="pxv">{money(px(s))}</b>
                    <span>{Number.isFinite(s.change24h) ? <span className="delta"><s className={down ? '' : 'up'}>{down ? '▼' : '▲'}</s>{Math.abs(s.change24h).toFixed(1)}%</span> : '—'}</span>
                    <Spark points={s.trend} />
                    <span className="gpv">{Number.isFinite(s.gapPct) ? pct(s.gapPct) : '—'}</span>
                  </li>
                );
              }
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

        {(() => {
          const agent = (
            <div className="tile" style={wide ? undefined : { marginTop: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: wide ? 42 : 19 }}>Agent activity</h3><span className="pillchip"><span className="dot" />Live</span></div>
              {d.items.length === 0 ? (
                <div className="row top" style={{ marginTop: wide ? 30 : 16 }}><span className="gl sm"><Ic n="bot" /></span>
                  <div><h3 style={{ fontSize: wide ? 32 : 15 }}>No decisions yet</h3><p style={{ marginTop: 3 }}>When your engine runs, each decision and its signed receipt appears here.</p></div></div>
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
          );
          if (wide) {
            return (
              <div className="grid2" style={{ marginTop: 24 }}>
                {agent}
                <div className="tile">
                  <h3 style={{ fontSize: 42 }}>Market tape</h3><p className="mut" style={{ marginTop: 4 }}>Large trades on Base</p>
                  <ul className="tape">
                    {trades.slice(0, 5).map((t) => {
                      const sell = String(t.side).toLowerCase() === 'sell';
                      return (
                        <li key={t.tx ?? t.time + t.ticker} className={sell ? 'sell' : 'buy'}>
                          <span className="tr"><Ic n={sell ? 'down' : 'up'} s={20} /></span>
                          <div><b>{t.ticker} {t.side} {compactUsd(t.usd)}</b><span>{t.venue}{t.venue ? ', ' : ''}{agoText(t.time)}</span></div>
                        </li>
                      );
                    })}
                    {trades.length === 0 && <li><div><span>{tape ? 'No large trades right now' : 'Loading…'}</span></div></li>}
                  </ul>
                </div>
              </div>
            );
          }
          return (
            <>
              {agent}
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
            </>
          );
        })()}
        <Foot ctx={ctx} />
      </div>
    </section>
  );
}

export function Safety({ d, st, halted, onKill, ctx }) {
  const wide = Boolean(ctx && ctx.wide);
  const status = halted === undefined ? 'Status unknown' : halted ? 'Trading halted' : 'Trading active';
  const live = st && !st.empty;
  return (
    <section className={'screen' + (wide ? ' on' : '')} aria-label="Safety">
      <Hero k="safety" wide={wide} brand={ctx && ctx.brand}>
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
          {wide ? (
            <div className="tile blush pr wide kill-card"><div className="t"><span className="gl"><Ic n="power" /></span><h3>One tap kill switch</h3><p>Halt all trading at any time. Only your signature can turn it back on.</p></div>
              <button type="button" className="killbtn" onClick={onKill}><Ic n="power" s={20} />Halt all trading</button></div>
          ) : (
            <div className="tile blush pr wide"><span className="gl"><Ic n="power" /></span><h3>One tap kill switch</h3><p>Halt all trading at any time. Only your signature can turn it back on.</p>
              <button type="button" className="killbtn" onClick={onKill}><span style={{ display: 'grid', placeItems: 'center' }}><Ic n="power" s={20} /></span>Halt all trading</button></div>
          )}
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
