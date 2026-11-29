import React from 'react';
import { ago } from './data.js';
import { CHECK_COUNT } from './checks.js';

/* ---------- icons ---------- */
export const P = {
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
export function Ic({ n, s = 22 }) {
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[n] }} />
  );
}

export function Brand({ id }) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <defs><linearGradient id={'mg' + id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff8a5c" /><stop offset="1" stopColor="#b5306e" /></linearGradient></defs>
      <circle cx="14" cy="14" r="14" fill={`url(#mg${id})`} />
      <path d="M8 19v-9.5l6 6 6-6V19" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- page header texture ---------- */
export const WAVES = Array.from({ length: 10 }, (_, i) => {
  const y = 30 + i * 26;
  return (
    <path key={i} d={`M-10 ${y} C 90 ${y - 34 + i * 3}, 170 ${y + 46}, 260 ${y + 8} S 380 ${y - 26}, 410 ${y + 10}`} fill="none" stroke={`rgba(255,220,236,${(0.05 + i * 0.008).toFixed(3)})`} strokeWidth="1.2" />
  );
});
export const CUTS = {
  overview: 'M0 58V30C60 4 118 6 188 28S322 56 390 22V58Z',
  how: 'M0 58V34C70 6 130 2 198 24S330 58 390 18V58Z',
  live: 'M0 58V26C64 2 126 10 194 32S326 54 390 26V58Z',
  safety: 'M0 58V30C70 8 132 10 200 30S328 52 390 16V58Z',
};
export const CUTS_WIDE = {
  overview: 'M0 120V64C150 8 300 14 470 60S800 116 980 46V120Z',
  how: 'M0 120V72C170 14 320 6 500 54S820 112 980 34V120Z',
  live: 'M0 120V56C160 6 320 22 490 66S810 112 980 52V120Z',
  safety: 'M0 120V66C180 12 330 8 510 58S830 110 980 40V120Z',
};
export function Hero({ cut, k, wide, brand, children }) {
  const path = cut ?? (wide ? CUTS_WIDE[k] : CUTS[k]);
  return (
    <div className="hero">
      <svg className="waves" viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden="true">{WAVES}</svg>
      {brand}
      {children}
      <svg className="cut" viewBox={wide ? '0 0 980 120' : '0 0 390 58'} preserveAspectRatio="none" aria-hidden="true"><path style={{ fill: 'var(--paper)' }} d={path} /></svg>
    </div>
  );
}

/* ---------- helpers ---------- */
export function navigate(path) {
  if (window.location.pathname !== path) window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
export function initialTheme() {
  try {
    const s = window.localStorage.getItem('mx-theme');
    if (s === 'light' || s === 'dark') return s;
  } catch (e) { /* ignore */ }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function Spark({ points }) {
  if (!Array.isArray(points) || points.length < 2) return <span className="sp">—</span>;
  const w = 54, h = 24;
  const mn = Math.min(...points), mx = Math.max(...points);
  const pts = points.map((v, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)).toFixed(1)}`).join(' ');
  return (
    <svg className="sp" viewBox={`0 0 ${w} ${h}`} width={w} height={h} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points={pts} /></svg>
  );
}
export const agoText = (ts) => { const a = ago(ts); return a === '' ? '' : a === 'Now' ? 'just now' : a + ' ago'; };

/* ---------- content from your design ---------- */
export const STEPS = [
  ['doc', 'Write your mandate', 'Say your rules in plain English. Metraxia shows them back as structured rules, and nothing is active until you confirm.'],
  ['spark', 'Agent proposes', 'It researches the market, proposes trades with a reason, and rebalances on your schedule.'],
  ['shield', 'Engine checks', `Plain code, not the AI model, runs ${CHECK_COUNT} checks. Block always wins, and it fails closed.`],
  ['link', 'Signed receipt', 'Approved trades run through your smart account. Every decision gets a signed record you can verify.'],
];
export const ENG = [
  ['coin', 'Real tokens only', 'Trades only use token addresses you allowed'],
  ['scale', 'Multiplier-aware caps', 'Position limits stay true after splits and dividends'],
  ['pause', 'Corporate actions', 'Paused while a split or dividend is in progress'],
  ['clock', 'Fresh prices', 'Stale reference prices are caught, even off-hours'],
  ['gap', 'Price gap', 'Blocks trades when market and reference prices drift apart'],
  ['drop', 'Pool depth', 'Order size is checked against liquidity and slippage'],
];
export const CTL = [
  ['pen', 'Your signature on big trades', 'Over-limit trades wait for you, tied to that exact trade'],
  ['close', 'The agent cannot approve itself', 'It can propose, but never sign or release a trade'],
  ['clock', 'Silence means no', 'An approval nobody answers expires as a block'],
  ['power', 'One tap kill switch', 'Halt all trading at any time'],
];
export const PR = [
  ['close', 'The agent cannot approve itself', 'The agent proposes. Only code decides, and only your signature releases a trade over your limit.'],
  ['lock', 'Metraxia never holds your funds', 'Trades run through your own smart account. Connecting is read-only and nothing moves without your signature and the limits you set.'],
  ['clock', 'Silence means no', 'An approval request that nobody answers expires as a block, so a trade never waits open.'],
  ['link', 'Every decision leaves a receipt', 'Each decision is signed and chained to the one before, so a changed or missing receipt is detectable.'],
];
