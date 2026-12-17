import { redis } from './store.js';
import { secondPrice } from './second.js';
import { juryFor } from './jury.js';

const KEY = 'mx:disp';
const KEEP = 3000;
const EVERY_S = 840;

export async function sampleMarket({ stocks, regime, now }) {
  try {
    if ((await redis(['SET', 'mx:disp:lock', '1', 'NX', 'EX', String(EVERY_S)])) !== 'OK') return false;
    const rows = [];
    for (const s of stocks) {
      if (!(s.refPrice > 0 && s.dexPrice > 0)) continue;
      const second = regime === 'POLICED' ? await secondPrice(s.ticker, now) : { status: 'off' };
      const j = juryFor({ regime, now, token: s, second });
      const mult = s.multiplier > 0 ? s.multiplier : 1;
      const und = second.status === 'ok' ? Math.round((((s.dexPrice / mult) - second.price) / second.price) * 10000) : null;
      rows.push([s.ticker, Math.round(((s.dexPrice - s.refPrice) / s.refPrice) * 10000), j.verdict, j.dispersionBps ?? null, und]);
    }
    if (!rows.length) return false;
    await redis(['RPUSH', KEY, JSON.stringify({ t: now, r: regime, rows })]);
    await redis(['LTRIM', KEY, String(-KEEP), '-1']);
    return true;
  } catch {
    return false;
  }
}

const pick = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);

export function summarize(samples) {
  const out = {};
  for (const regime of ['POLICED', 'EXTENDED', 'VOID']) {
    const gaps = [];
    let n = 0;
    for (const s of samples) {
      if (s.r !== regime) continue;
      n += 1;
      for (const row of s.rows) if (Number.isFinite(row[1])) gaps.push(Math.abs(row[1]));
    }
    gaps.sort((a, b) => a - b);
    out[regime] = { samples: n, medianBps: pick(gaps, 0.5), p90Bps: pick(gaps, 0.9) };
  }
  return out;
}

export async function readSamples() {
  const raw = (await redis(['LRANGE', KEY, '0', '-1'])) ?? [];
  return raw.map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
}
