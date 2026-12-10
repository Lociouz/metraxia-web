import React, { useEffect, useMemo, useRef, useState } from 'react';
import './search.css';
import { Mark } from '../ui.jsx';

export const TICKERS = ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'GOOGL', 'AMZN'];
export const FRAMES = [['15m', 'Last 24 hours'], ['1H', 'Last 4 days'], ['4H', 'Last 15 days'], ['1D', 'Last 90 days']];
const UP = '#7be0b0';
const DOWN = '#ff6b7f';
const PEACH = '#ffc7a1';

const num = (v) => Number.isFinite(v);
export const usd = (v) => (num(v) ? '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');
const compact = (v) => (num(v) ? '$' + Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v) : '—');
const nameOf = (s) => String((s && s.name) || '').replace(/ ?(Tokenized|tokenized).*$/, '');
const shortHex = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—');
const signed = (v) => (num(v) ? `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%` : '—');

/** Real candles for one stock from /api/candles. Pass null to stay idle. */
export function useCandles(ticker, tf) {
  const [s, setS] = useState({ key: '', data: null, error: '', loading: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!ticker) return undefined;
    let alive = true;
    const key = `${ticker}|${tf}`;
    setS((p) => ({ key, data: p.key === key ? p.data : null, error: '', loading: true }));
    const run = () => fetch(`/api/candles?ticker=${ticker}&tf=${tf}`)
      .then((r) => r.json().then((j) => ({ r, j })))
      .then(({ r, j }) => {
        if (!alive) return;
        if (!r.ok || !j.ok) throw new Error(j.error || 'The site could not load candles.');
        setS({ key, data: j, error: '', loading: false });
      })
      .catch((e) => { if (alive) setS((p) => ({ ...p, loading: false, error: String((e && e.message) || 'Could not reach the site.') })); });
    run();
    const t = setInterval(run, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [ticker, tf, tick]);
  const key = `${ticker}|${tf}`;
  return { data: s.key === key ? s.data : null, error: s.key === key ? s.error : '', loading: s.key === key ? s.loading : Boolean(ticker), reload: () => setTick((n) => n + 1) };
}

/** The facts shown next to the chart. Each row: [label, value, copyable text]. */
export function factsOf(s, cd) {
  const pool = cd && cd.data && cd.data.pool;
  const liq = pool && num(pool.liquidityUsd) ? pool.liquidityUsd : s && s.liquidityUsd;
  return [
    ['Reference price', s && num(s.refPrice) ? usd(s.refPrice) : '—'],
    ['Venue', pool && pool.dex ? pool.dex : '—'],
    ['Pool liquidity', compact(liq)],
    ['Contract', shortHex(s && s.address), s && s.address],
  ];
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmtTime = (t, tf) => {
  const d = new Date(t);
  const day = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  if (tf === '4H' || tf === '1D') return day;
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return tf === '1H' ? `${day}, ${time}` : time;
};
const fmtFull = (t, tf) => {
  const d = new Date(t);
  return tf === '1D' ? d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
    : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
};

function Plot({ candles, tf }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 640, h: 300 });
  const [hi, setHi] = useState(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const set = (w, h) => setSize((p) => (Math.abs(p.w - w) < 1 && Math.abs(p.h - h) < 1 ? p : { w: Math.round(w), h: Math.round(h) }));
    set(el.clientWidth || 640, el.clientHeight || 300);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((es) => { const r = es[0].contentRect; set(r.width, r.height); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setHi(null); }, [candles]);

  const g = useMemo(() => {
    const n = candles.length;
    if (!n) return null;
    const { w, h } = size;
    const L = 6; const R = 64; const T = 8; const Bt = 22;
    const pw = Math.max(40, w - L - R);
    const ph = Math.max(60, h - T - Bt);
    const volH = ph * 0.16;
    const priceH = ph - volH - 8;
    let lo = Infinity; let hiP = -Infinity; let vmax = 0;
    candles.forEach((c) => { lo = Math.min(lo, c.l); hiP = Math.max(hiP, c.h); vmax = Math.max(vmax, c.v); });
    if (hiP - lo < hiP * 0.0004) { lo -= hiP * 0.005; hiP += hiP * 0.005; }
    const pad = (hiP - lo) * 0.07;
    lo -= pad; hiP += pad;
    const y = (p) => T + priceH * (1 - (p - lo) / (hiP - lo));
    const step = pw / n;
    const bw = clamp(step * 0.62, 1.5, 14);
    const ticks = [0, 1, 2, 3].map((k) => lo + ((hiP - lo) * (k + 0.5)) / 4);
    const spots = w < 520 ? 3 : 5;
    const labels = Array.from({ length: spots }, (_, k) => Math.round((k * (n - 1)) / (spots - 1)));
    return { n, w, h, L, R, T, Bt, pw, ph, volH, priceH, lo, hiP, vmax, y, step, bw, ticks, labels };
  }, [candles, size]);

  const quiet = candles.length ? candles.filter((c) => c.v === 0).length / candles.length : 0;
  const move = (e) => {
    if (!g) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (g.w / (rect.width || g.w));
    setHi(clamp(Math.floor((x - g.L) / g.step), 0, g.n - 1));
  };
  const last = candles[candles.length - 1];
  const shown = g ? candles[hi === null ? g.n - 1 : hi] : null;
  const dir = (c) => (c.c >= c.o ? UP : DOWN);

  return (
    <div className="sx-plot">
      <div className="sx-read" aria-live="polite">
        {shown ? (
          <>
            <span className="sx-when">{fmtFull(shown.t, tf)}</span>
            <span>Open <b>{usd(shown.o)}</b></span>
            <span>High <b>{usd(shown.h)}</b></span>
            <span>Low <b>{usd(shown.l)}</b></span>
            <span>Close <b style={{ color: dir(shown) }}>{usd(shown.c)}</b></span>
            <span className="sx-vol">Volume <b>{compact(shown.v)}</b></span>
          </>
        ) : <span className="sx-when">Move over the chart to read each candle</span>}
      </div>
      <div className="sx-box" ref={box}>
        {g && (
          <svg width={g.w} height={g.h} viewBox={`0 0 ${g.w} ${g.h}`} role="img" aria-label={`Candle chart, ${candles.length} candles`} style={{ touchAction: 'pan-y' }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHi(null)}>
            {g.ticks.map((p) => (
              <g key={p}>
                <line x1={g.L} x2={g.w - g.R} y1={g.y(p)} y2={g.y(p)} stroke="rgba(255,199,161,.10)" strokeWidth="1" />
                <text x={g.w - g.R + 8} y={g.y(p) + 4} fontSize="11" fill="rgba(251,233,225,.6)">{usd(p)}</text>
              </g>
            ))}
            {candles.map((c, i) => {
              const cx = g.L + g.step * (i + 0.5);
              const col = dir(c);
              const top = g.y(Math.max(c.o, c.c));
              const bh = Math.max(1.5, Math.abs(g.y(c.o) - g.y(c.c)));
              const dim = c.v === 0 ? 0.45 : 1;
              const vh = g.vmax ? (c.v / g.vmax) * g.volH : 0;
              return (
                <g key={c.t} opacity={dim}>
                  <rect x={cx - g.bw / 2} y={g.T + g.ph - vh} width={g.bw} height={vh} fill={col} opacity="0.28" rx="1" />
                  <line x1={cx} x2={cx} y1={g.y(c.h)} y2={g.y(c.l)} stroke={col} strokeWidth="1.2" strokeLinecap="round" />
                  <rect x={cx - g.bw / 2} y={top} width={g.bw} height={bh} fill={col} rx={Math.min(2, g.bw / 3)} />
                </g>
              );
            })}
            {g.labels.map((i, k) => (
              <text key={i} x={g.L + g.step * (i + 0.5)} y={g.h - 5} fontSize="11" fill="rgba(251,233,225,.55)" textAnchor={k === 0 ? 'start' : k === g.labels.length - 1 ? 'end' : 'middle'}>{fmtTime(candles[i].t, tf)}</text>
            ))}
            {last && (
              <g>
                <line x1={g.L} x2={g.w - g.R} y1={g.y(last.c)} y2={g.y(last.c)} stroke={PEACH} strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
                <rect x={g.w - g.R + 2} y={g.y(last.c) - 9} width={g.R - 4} height="18" rx="9" fill={PEACH} />
                <text x={g.w - g.R / 2} y={g.y(last.c) + 4} fontSize="11" fontWeight="600" fill="#3a0a1d" textAnchor="middle">{usd(last.c)}</text>
              </g>
            )}
            {hi !== null && (
              <g pointerEvents="none">
                <line x1={g.L + g.step * (hi + 0.5)} x2={g.L + g.step * (hi + 0.5)} y1={g.T} y2={g.T + g.ph} stroke="rgba(251,233,225,.35)" strokeWidth="1" />
                <circle cx={g.L + g.step * (hi + 0.5)} cy={g.y(candles[hi].c)} r="4" fill={PEACH} stroke="#3a0a1d" strokeWidth="2" />
              </g>
            )}
          </svg>
        )}
      </div>
      {quiet > 0.5 && <p className="sx-quiet">Many of these candles had no trades. This pool is quiet, so the price barely moves between trades.</p>}
    </div>
  );
}

const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
);

/** The Search screen. `phone` switches to the stacked phone layout. */
export default function Search({ phone, stocks, pick, setPick, tf, setTf, cd, copy }) {
  const [q, setQ] = useState('');
  const byTicker = useMemo(() => Object.fromEntries((stocks || []).map((s) => [s.ticker, s])), [stocks]);
  const needle = q.trim().toLowerCase();
  const shownTickers = TICKERS.filter((t) => !needle || t.toLowerCase().includes(needle) || nameOf(byTicker[t]).toLowerCase().includes(needle));
  const s = byTicker[pick];
  const candles = (cd.data && cd.data.candles) || [];
  const first = candles[0];
  const last = candles[candles.length - 1];
  const rangeChg = first && last && first.o ? ((last.c - first.o) / first.o) * 100 : undefined;
  const price = s && num(s.dexPrice) ? s.dexPrice : s && num(s.refPrice) ? s.refPrice : last ? last.c : undefined;
  const hiP = candles.length ? Math.max(...candles.map((c) => c.h)) : undefined;
  const loP = candles.length ? Math.min(...candles.map((c) => c.l)) : undefined;
  const volSum = candles.reduce((a, c) => a + c.v, 0);
  const caption = (FRAMES.find((f) => f[0] === tf) || FRAMES[1])[1];
  const tfBar = (
    <div className="sx-tf" role="group" aria-label="Timeframe">
      {FRAMES.map(([id]) => <button key={id} type="button" aria-pressed={tf === id} onClick={() => setTf(id)}>{id}</button>)}
    </div>
  );
  const facts = factsOf(s, cd);
  return (
    <div className={'sx' + (phone ? ' phone' : '')}>
      {!phone && <div className="ax-head"><h2>Stocks</h2>{tfBar}</div>}
      <div className="sx-top">
        <label className="sx-find"><SearchIcon /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a stock" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Search a stock" /></label>
        <div className="sx-chips" role="group" aria-label="Stocks">
          {shownTickers.map((t) => {
            const c = byTicker[t] && byTicker[t].change24h;
            return (
              <button key={t} type="button" className={'sx-chip' + (pick === t ? ' on' : '')} aria-pressed={pick === t} onClick={() => setPick(t)}>
                <span className="sx-mk"><Mark ticker={t} size={16} /></span>{t}
                {num(c) && <small style={{ color: pick === t ? undefined : c < 0 ? DOWN : UP }}>{c < 0 ? '▼' : '▲'} {Math.abs(c).toFixed(1)}%</small>}
              </button>
            );
          })}
          {!shownTickers.length && <span className="sx-none">Metraxia trades the six stocks on its watchlist. Try AAPL or Nvidia.</span>}
        </div>
      </div>
      <div className="sx-price">
        <span className="sx-mk big"><Mark ticker={pick} size={26} /></span>
        <div className="sx-name"><b>{pick}</b><small>{nameOf(s) || 'Tokenized stock on Base'}</small></div>
        <div className="sx-now"><b>{usd(price)}</b><small>{caption}</small></div>
        <div className="sx-pills">
          {num(rangeChg) && <span className="sx-pill" style={{ color: rangeChg < 0 ? DOWN : UP }}>{signed(rangeChg)} in range</span>}
          {s && num(s.change24h) && <span className="sx-pill" style={{ color: s.change24h < 0 ? DOWN : UP }}>{signed(s.change24h)} 24h</span>}
        </div>
        {phone && tfBar}
      </div>
      {cd.error && !candles.length ? (
        <div className="sx-plot sx-state"><b>Could not load candles</b><p>{cd.error}</p><button type="button" onClick={cd.reload}>Try again</button></div>
      ) : cd.loading && !cd.data ? (
        <div className="sx-plot sx-state"><b>Loading real candles…</b><p>Reading the {pick} pool on Base.</p></div>
      ) : !candles.length ? (
        <div className="sx-plot sx-state"><b>No trades in this window yet</b><p>{(cd.data && cd.data.note) || 'Try a longer timeframe.'}</p></div>
      ) : <Plot candles={candles} tf={tf} />}
      <div className="sx-stats">
        <div><span>Range high</span><b>{usd(hiP)}</b></div>
        <div><span>Range low</span><b>{usd(loP)}</b></div>
        <div><span>Volume</span><b>{candles.length ? compact(volSum) : '—'}</b></div>
        <div><span>Gap to reference</span><b>{s && num(s.gapPct) ? s.gapPct.toFixed(2) + '%' : '—'}</b></div>
      </div>
      {phone && (
        <dl className="sx-facts">
          {facts.map(([k, v, c]) => (
            <div key={k}><dt>{k}</dt><dd>{c ? <button type="button" onClick={() => copy && copy(c)} title="Tap to copy">{v}</button> : v}</dd></div>
          ))}
        </dl>
      )}
      <p className="sx-src">Candles are real trades from the {pick} pool on Base{cd.data && cd.data.pool && cd.data.pool.dex ? ` (${cd.data.pool.dex})` : ''}. Prices update every minute.</p>
    </div>
  );
}
