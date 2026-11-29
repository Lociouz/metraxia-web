import { useEffect, useState } from 'react';

/** Turns the engine's paper book ({ cashUsd, units }) and live prices into holdings. Returns null if there is no book. */
export function holdings(book, stocks) {
  if (!book || typeof book !== 'object') return null;
  const byAddr = Object.fromEntries((stocks || []).map((s) => [String(s.address).toLowerCase(), s]));
  const rows = [];
  for (const [addr, units] of Object.entries(book.units || {})) {
    const s = byAddr[addr.toLowerCase()];
    const n = Number(units);
    if (!s || !(n > 0)) continue;
    const price = s.dexPrice ?? s.refPrice;
    if (!(price > 0)) continue;
    rows.push({ ticker: s.ticker, name: s.name, units: n, value: n * price });
  }
  const cash = Number(book.cashUsd) || 0;
  const total = cash + rows.reduce((a, r) => a + r.value, 0);
  rows.forEach((r) => { r.share = total ? (r.value / total) * 100 : 0; });
  rows.sort((a, b) => b.value - a.value);
  return { cash, rows, total };
}

/** "9:42" style countdown to a timestamp (ms). Returns "Expired" when it is over. */
export function useCountdown(ts) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((Number(ts) - now) / 1000));
  if (!(Number(ts) > 0) || s <= 0) return 'Expired';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
