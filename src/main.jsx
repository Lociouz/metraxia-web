import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// Desktop: the whole site is ONE screen that never scrolls. It is laid out on a canvas
// that exactly fills the window, and scaled down on small screens so everything fits.
// Phone (under 900px wide): a stacked layout that scrolls normally.
const DESIGN_WIDTH = 1560;
const DESIGN_HEIGHT = 1000;

function measure() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w < 900) return { phone: true };
  const s = Math.min(1, w / DESIGN_WIDTH, h / DESIGN_HEIGHT);
  return { phone: false, s, w: w / s, h: h / s };
}

function Fit({ children }) {
  const [m, setM] = useState(measure);
  useEffect(() => {
    const on = () => setM(measure());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('desk', !m.phone);
  }, [m.phone]);
  if (m.phone) return children;
  return (
    <div style={{ width: m.w, height: m.h, transform: `scale(${m.s})`, transformOrigin: '0 0' }}>{children}</div>
  );
}

createRoot(document.getElementById('root')).render(<Fit><App /></Fit>);
