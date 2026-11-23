import React, { useEffect, useState } from 'react';

/* ---------- tiny router ---------- */
export function useRoute() {
  const [p, setP] = useState(window.location.pathname);
  useEffect(() => {
    const f = () => setP(window.location.pathname);
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);
  return p;
}
export function Link({ to, children, className, ...rest }) {
  const go = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo(0, 0);
  };
  return <a href={to} onClick={go} className={className} {...rest}>{children}</a>;
}

/* ---------- icons (stroke, 24px) ---------- */
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  pulse: 'M3 12h4l2-6 4 12 2-6h6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  shieldCheck: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  arrowUR: 'M7 17L17 7M8 7h9v9',
  arrowUL: 'M17 17L7 7M16 7H7v9',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  doc: 'M7 3h7l4 4v14H7z M14 3v4h4',
  check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12M18 6L6 18',
  percent: 'M19 5L5 19',
  gauge: 'M4 17a8 8 0 1 1 16 0 M12 17l4-5',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  power: 'M12 3v9 M6.5 6.5a8 8 0 1 0 11 0',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 7l2-3h12 M16 14h3',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  chevron: 'M9 6l6 6-6 6',
};
export function Icon({ name, size = 20, stroke = 1.8, className }) {
  const extra = {
    grid: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
    candles: <><path d="M8 3v18M16 3v18" /><rect x="5.5" y="8" width="5" height="8" rx="1" /><rect x="13.5" y="6" width="5" height="9" rx="1" /></>,
    percent: <><path d="M19 5L5 19" /><circle cx="7.5" cy="7.5" r="2" /><circle cx="16.5" cy="16.5" r="2" /></>,
  }[name];
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {extra ?? P[name].split(' M').map((d, i) => <path key={i} d={(i ? 'M' : '') + d} />)}
    </svg>
  );
}

/* ---------- one-color stock marks ---------- */
export function Mark({ ticker, size = 22 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true };
  switch (ticker) {
    case 'MSFT': return <svg {...common}><rect x="3.5" y="3.5" width="8" height="8" /><rect x="12.5" y="3.5" width="8" height="8" /><rect x="3.5" y="12.5" width="8" height="8" /><rect x="12.5" y="12.5" width="8" height="8" /></svg>;
    case 'GOOGL': return <svg {...common}><text x="12" y="18.5" textAnchor="middle" fontSize="20" fontWeight="700" fontFamily="Poppins, Arial, sans-serif">G</text></svg>;
    case 'AMZN': return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><text x="12" y="15" textAnchor="middle" fontSize="16" fontWeight="700" fontFamily="Poppins, Arial, sans-serif" fill="currentColor" stroke="none">a</text><path d="M4.5 17.5c4.5 3 10.5 3 15 0M17 16.8l2.5.7-.7-2.5" /></svg>;
    case 'TSLA': return <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21V9.5M3.5 7.2c3-2.2 5.3-2.6 8.5-1.2 3.2-1.4 5.5-1 8.5 1.2" /></svg>;
    case 'AAPL': return <svg {...common}><path d="M16.4 12.6c0-2.2 1.8-3.2 1.9-3.3-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.6.8-3.3.8-.7 0-1.7-.8-2.9-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.7-.4 6.8 1.1 9 .8 1.1 1.6 2.3 2.8 2.3 1.1 0 1.5-.7 2.9-.7 1.4 0 1.7.7 2.9.7 1.2 0 2-1.1 2.7-2.2.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.3-.9-2.3-3.6zM14.2 6.2c.6-.8 1-1.8.9-2.8-.9 0-2 .6-2.6 1.4-.6.7-1.1 1.7-.9 2.7 1 .1 2-.5 2.6-1.3z" /></svg>;
    case 'NVDA': return <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none" /></svg>;
    default: return <svg {...common}><text x="12" y="16" textAnchor="middle" fontSize="9" fontWeight="700" fontFamily="Poppins, Arial, sans-serif">{String(ticker ?? '').slice(0, 3)}</text></svg>;
  }
}
export function Logo({ ticker, size = 46 }) {
  return <span className="logo-badge" style={{ width: size, height: size }}><Mark ticker={ticker} size={size * 0.5} /></span>;
}

export function MButton() {
  return (
    <Link to="/" className="m-button" aria-label="Metraxia home">
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="39" cy="14" r="3.6" fill="#ffb48a" /><path d="M13 48V22l13 14 13-14v26M43 22v26" fill="none" stroke="#ffe3cf" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </Link>
  );
}

/** One-line sparkline from real hourly closes. */
export function Spark({ points = [], down = false, w = 110, h = 30 }) {
  if (points.length < 2) return <span className="spark-empty">—</span>;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const xy = points.map((v, i) => [(i / (points.length - 1)) * (w - 6) + 2, h - 4 - ((v - min) / span) * (h - 8)]);
  const d = xy.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={'spark' + (down ? ' down' : '')} aria-hidden="true">
      <path d={d} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx={lx} cy={ly} r="2.8" />
    </svg>
  );
}
