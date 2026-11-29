import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Three layouts, chosen when the page loads:
//  phone: under 700px wide. Its own stacked layout (Phone.jsx + phone.css) that scrolls.
//  wide:  a touch screen up to 1100px wide, which is a phone with "Desktop site" on, or a tablet.
//         Your Desktop-site design (Wide.jsx + wide.css) that scrolls.
//  desk:  everything else. One screen that never scrolls, scaled to fit the window (App.jsx + styles.css).
// The layouts use different stylesheets, so only the one that is needed is loaded.
const DESIGN_WIDTH = 1560;
const DESIGN_HEIGHT = 1000;
const PHONE_MAX = 700;
const WIDE_MAX = 1100;

function modeFor() {
  const w = window.innerWidth;
  if (w < PHONE_MAX) return 'phone';
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (w <= WIDE_MAX && touch && !window.location.pathname.startsWith('/app')) return 'wide';
  return 'desk';
}

function measure() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = Math.min(1, w / DESIGN_WIDTH, h / DESIGN_HEIGHT);
  return { s, w: w / s, h: h / s };
}

function Fit({ children }) {
  const [m, setM] = useState(measure);
  useEffect(() => {
    const on = () => setM(measure());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.add('desk');
  }, []);
  return (
    <div style={{ width: m.w, height: m.h, transform: `scale(${m.s})`, transformOrigin: '0 0' }}>{children}</div>
  );
}

async function boot() {
  const root = createRoot(document.getElementById('root'));
  const mode = modeFor();
  if (mode === 'phone') {
    const { default: Phone } = await import('./Phone.jsx');
    root.render(<Phone />);
  } else if (mode === 'wide') {
    const { default: Wide } = await import('./Wide.jsx');
    root.render(<Wide />);
  } else {
    await import('./styles.css');
    const { default: App } = await import('./App.jsx');
    root.render(<Fit><App /></Fit>);
  }
  // If the screen or the page moves into another layout (rotating a tablet, opening the app), reload
  // so the right layout and stylesheet are loaded.
  const check = () => { if (modeFor() !== mode) window.location.reload(); };
  window.addEventListener('resize', check);
  window.addEventListener('popstate', check);
}

boot();
