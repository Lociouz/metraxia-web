import React, { useState } from 'react';
import { Icon, Link, Logo, Spark } from '../ui.jsx';
import { ago, compactUsd, describe, money, pct, useReceipts, useStocks, useTape } from '../data.js';

export default function LiveActivity() {
  const { data: sd } = useStocks();
  const { data: rec } = useReceipts();
  const { data: tape } = useTape();
  const [tab, setTab] = useState('All');
  const stocks = sd?.stocks ?? [];
  const d = describe(rec?.receipts ?? []);
  const px = (s) => s.dexPrice ?? s.refPrice;
  let rows = stocks;
  if (tab === 'Movers') rows = [...stocks].sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0)).slice(0, 3);
  if (tab === 'Held') rows = [];
  const total = Math.max(d.total, 1);
  const pctOf = (n) => (n / total) * 100 + '%';
  const open = sd?.marketOpen;
  return (
    <>
      <div className="page-head">
        <div><h1>Live activity</h1><p>What you see inside the app, from real prices and your engine's receipts</p></div>
        <div style={{ display: 'flex', gap: 14 }}>
          <span className="badge"><span className="dot" /> Agent watching {stocks.length || '—'} stocks</span>
          <span className="badge"><Icon name="moon" size={20} /> Off-hours limits on</span>
        </div>
      </div>

      <div className="row stats">
        <div className="card stat"><small>Portfolio value</small><div className="v">{money(d.portfolioTotalUsd)}</div>{d.portfolioTotalUsd === undefined && <span className="chip">No receipts yet</span>}</div>
        <div className="card stat"><small>Trades checked today</small><div className="v">{d.total}</div>
          <div className="bar"><i style={{ width: pctOf(d.passed), background: '#c98a6e' }} /><i style={{ width: pctOf(d.blocked), background: '#4a0d22', marginLeft: 4 }} /><i style={{ width: pctOf(d.waiting), background: '#ffbf98', marginLeft: 4 }} /></div>
          <small style={{ marginTop: 10 }}>{d.passed} passed · {d.blocked} blocked · {d.waiting} waiting</small></div>
        <div className="card stat"><small>US market</small><div className="v">{sd ? (open ? 'Open' : 'Closed') : '—'}</div>
          <small style={{ marginTop: 4 }}>{sd && !open ? `Reopens ${sd.nextOpenLabel}` : sd ? 'Regular hours' : ''}</small>
          {sd && !open && <span className="chip" style={{ background: '#e3d2cb', color: '#4d3238' }}>Reference price frozen</span>}</div>
        <div className="card stat"><small>Biggest position</small><div className="v">—</div><small style={{ marginTop: 10 }}>Shown once your engine reports positions</small></div>
      </div>

      <div className="row live-grid">
        <div className="card">
          <div className="card-top"><h2>Watchlist</h2><div className="tabs-mini">{['All', 'Held', 'Movers'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div></div>
          {!sd ? <p className="empty">Loading live prices…</p> : rows.length === 0 ? <p className="empty">{tab === 'Held' ? 'No positions reported yet.' : 'No stocks found.'}</p> : (
            <table className="wl">
              <thead><tr><th>Stock</th><th>Price</th><th>24h</th><th className="hide-s">Trend</th><th>Price gap</th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={s.ticker}>
                  <td><div className="name"><Logo ticker={s.ticker} size={48} /><div><b>{s.ticker}</b><small>{String(s.name ?? '').replace(/ ?(Tokenized|tokenized).*$/, '')}</small></div></div></td>
                  <td className="px">{money(px(s))}</td>
                  <td>{Number.isFinite(s.change24h) ? <span className={'chg' + (s.change24h < 0 ? ' down' : '')}>{s.change24h < 0 ? '▼' : '▲'} {Math.abs(s.change24h).toFixed(1)}%</span> : '—'}</td>
                  <td className="hide-s"><Spark points={s.trend} down={s.change24h < 0} /></td>
                  <td>{Number.isFinite(s.gapPct) ? <span className={'gap' + (s.gapPct >= 0.75 ? ' hi' : '')}>{pct(s.gapPct)}</span> : '—'}</td>
                </tr>))}</tbody>
            </table>
          )}
        </div>
        <div className="card">
          <div className="card-top"><h2>Agent activity</h2><span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span className="dot" style={{ width: 14, height: 14 }} /> Live</span></div>
          {d.items.length === 0 ? <p className="empty">No decisions yet. When your engine runs, each decision and its signed receipt appears here.</p> : (
            <ul className="feed">{d.items.slice(0, 5).map((i) => (
              <li key={i.r.seq + i.r.hash}>
                <span className={'st ' + (i.waiting ? 'wait' : i.status === 'Approved' ? 'ok' : 'no')}><Icon name={i.waiting ? 'pulse' : i.status === 'Approved' ? 'check' : 'x'} size={22} stroke={2.4} /></span>
                <div><b>{i.waiting ? 'Escalated' : i.status}</b><p>{i.text}</p></div><time>{ago(i.ts)}</time>
              </li>))}</ul>
          )}
        </div>
      </div>

      <div className="card tape">
        <div><h3>Market tape</h3><small>Large trades on Base</small></div>
        {(tape?.trades ?? []).length === 0 ? <span className="muted">{tape ? 'No large trades right now' : 'Loading…'}</span> :
          tape.trades.slice(0, 3).map((t) => (
            <div className="t" key={t.tx ?? t.time + t.ticker}><Logo ticker={t.ticker} size={48} /><div><b>{t.ticker} {t.side} {compactUsd(t.usd)}</b><small>{t.venue}, {ago(t.time)} ago</small></div></div>))}
      </div>
      <p className="note">Prices and trades are live from Base. Decisions and receipts come from your engine.</p>
    </>
  );
}
