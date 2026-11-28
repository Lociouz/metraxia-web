import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Desktop: the whole site is ONE screen that never scrolls. It is laid out on a canvas
// that exactly fills the window, and scaled down on small screens so everything fits.
// Phone (under 900px wide): its own layout (Phone.jsx + phone.css) that scrolls normally.
// The two layouts load different stylesheets, so only the one that is needed is loaded.
const DESIGN_WIDTH = 1560;
const DESIGN_HEIGHT = 1000;
const PHONE_MAX = 900;

const isPhone = () => window.innerWidth < PHONE_MAX;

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
  const phoneAtStart = isPhone();
  if (phoneAtStart) {
    const { default: Phone } = await import('./Phone.jsx');
    root.render(<Phone />);
  } else {
    await import('./styles.css');
    const { default: App } = await import('./App.jsx');
    root.render(<Fit><App /></Fit>);
  }
  // Crossing the phone/desktop line (rotating a tablet, resizing the window) reloads the page,
  // so the right layout and stylesheet are loaded.
  window.addEventListener('resize', () => {
    if (isPhone() !== phoneAtStart) window.location.reload();
  });
}

boot();
