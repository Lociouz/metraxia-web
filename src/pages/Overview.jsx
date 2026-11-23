import React from 'react';
import { Icon, Link, Logo } from '../ui.jsx';
import { CHECK_COUNT } from '../checks.js';
import { ago, compactUsd, describe, pct, useReceipts, useStocks } from '../data.js';

function Panel({ stocks }) {
  const trend = (stocks.find((s) => s.trend?.length > 4)?.trend ?? [4, 6, 5, 7, 8, 7, 9, 10, 9, 11, 12, 12]).slice(-12);
  const min = Math.min(...trend), max = Math.max(...trend), span = max - min || 1;
  const bars = trend.map((v) => 0.22 + ((v - min) / span) * 0.6);
  const W = 1000, H = 520, bw = 44, gap = (W - 120 - bars.length * bw) / (bars.length - 1);
  const pts = bars.map((b, i) => [60 + i * (bw + gap) + bw / 2, H - 40 - b * (H - 160)]);
  return (
    <div className="hero-panel" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {bars.map((b, i) => <rect key={i} x={60 + i * (bw + gap)} y={H - 40 - b * (H - 160)} width={bw} height={b * (H - 160)} fill="#6a4338" opacity=".92" rx="4" />)}
        <path d={pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + (y - 70)).join(' ')} fill="none" stroke="#fff4ec" strokeWidth="3" strokeLinejoin="round" opacity=".85" />
      </svg>
    </div>
  );
}

function TradeCard({ top }) {
  const i = top?.r?.inputs;
  const t = i?.token;
  const gap = t && t.refPrice && Number.isFinite(t.dexPrice) ? (Math.abs(t.dexPrice - t.refPrice) / t.refPrice) * 100 : undefined;
  const share = i && i.portfolioTotalUsd ? (i.positionValueUsd / i.portfolioTotalUsd) * 100 : undefined;
  const refAge = t && Number.isFinite(t.refUpdatedAt) && Number.isFinite(top.ts) ? ago(t.refUpdatedAt, top.ts) : '';
  const body = !top ? 'Run the engine and its first decision appears here, with a signed receipt.'
    : top.waiting ? 'Only your signature on this exact trade releases it. Unsigned, it expires as a block.'
    : top.status === 'Approved' ? `All ${top.r.checks?.length ?? CHECK_COUNT} checks passed. A signed receipt was recorded.`
    : top.reason;
  const label = !top ? 'Waiting for the first decision' : top.waiting ? 'Escalated to you' : top.status;
  return (
    <div className="trade-card">
      <h3>{top ? top.what : 'No trades yet'}</h3>
      <div className="status"><Icon name="shieldCheck" size={20} /><span>{label}{top?.waiting && top.reason ? <><br />{top.reason}</> : null}</span></div>
      <p>{body}</p>
      <div className="trade-meta">
        <span><Icon name="gauge" size={18} /> {share !== undefined ? `${pct(share)} of portfolio` : '—'}</span>
        <span><Icon name="clock" size={18} /> {refAge ? (refAge === 'Now' ? 'Ref just updated' : `Ref ${refAge} old`) : 'Ref age —'}</span>
        <span><Icon name="percent" size={18} /> {gap !== undefined ? `${pct(gap, 2)} gap` : '— gap'}</span>
        <span><Icon name="drop" size={18} /> {t?.poolDepthUsd ? `Pool ${compactUsd(t.poolDepthUsd)}` : 'Pool —'}</span>
      </div>
      <div className="trade-actions">
        <Link to="/app"><i><Icon name="check" size={26} stroke={2.4} /></i>Approve</Link>
        <Link to="/app"><i><Icon name="x" size={24} stroke={2.4} /></i>Block</Link>
        <Link to="/safety"><i><Icon name="doc" size={24} /></i>Receipt</Link>
      </div>
    </div>
  );
}

export default function Overview() {
  const { data: stockData } = useStocks();
  const { data: rec } = useReceipts();
  const stocks = stockData?.stocks ?? [];
  const d = describe(rec?.receipts ?? []);
  const shown = stocks.slice(0, 3);
  return (
    <section className="hero">
      <h1>Autonomy<br />inside rules</h1>
      <span className="badge hero-live"><span className="dot" /> Live now, 24/7 on Base</span>
      <Panel stocks={stocks} />
      <p className="hero-copy">Metraxia is an AI agent that manages your tokenized stock portfolio on Base. You write the rules, and an independent engine checks every trade before it runs.</p>
      <Link to="/app" className="hero-cta">Launch app <Icon name="arrowUR" size={22} stroke={2.2} /></Link>
      <div className="card rules-card">
        <h2>Your rules, enforced</h2>
        <p className="muted" style={{ marginTop: 10, fontSize: 18, lineHeight: 1.5 }}>Code checks every trade before it runs, not the model. If a check fails, the trade does not execute.</p>
        <div className="rules-foot">
          <div><div className="big">{CHECK_COUNT}</div><div className="muted" style={{ marginTop: 4 }}>Checks per trade</div></div>
          <div className="avatars">{shown.map((s) => <Logo key={s.ticker} ticker={s.ticker} size={52} />)}</div>
          <Link to="/how-it-works" className="arrow-btn" aria-label="How it works"><Icon name="arrowUR" size={22} /></Link>
        </div>
      </div>
      <TradeCard top={d.items[0]} />
    </section>
  );
}
