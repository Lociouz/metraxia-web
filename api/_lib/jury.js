export const REGIME_TOLERANCE_BPS = { POLICED: 50, EXTENDED: 150, VOID: 400 };
const MIN_TOTAL_WEIGHT = 0.5;
const FRESH_MS = 5 * 60 * 1000;
const STALE_MS = 60 * 60 * 1000;
const EPS = 1e-9;

export const freshness = (ageMs) => (ageMs <= FRESH_MS ? 1 : ageMs >= STALE_MS ? 0 : 1 - (ageMs - FRESH_MS) / (STALE_MS - FRESH_MS));

export function weightedMedian(items) {
  const xs = items.filter((i) => i.w > 0).sort((a, b) => a.v - b.v);
  if (!xs.length) return null;
  const half = xs.reduce((s, i) => s + i.w, 0) / 2;
  let acc = 0;
  for (let i = 0; i < xs.length; i++) {
    acc += xs[i].w;
    if (Math.abs(acc - half) <= EPS && xs[i + 1]) return (xs[i].v + xs[i + 1].v) / 2;
    if (acc > half) return xs[i].v;
  }
  return xs[xs.length - 1].v;
}

export function jury({ jurors, local, regime, now }) {
  const live = (jurors ?? [])
    .map((j) => ({ ...j, w: (j.liq ?? 1) * freshness(now - j.at) }))
    .filter((j) => j.price > 0 && j.w > 0);
  const total = live.reduce((s, j) => s + j.w, 0);
  if (live.length < 2 || total < MIN_TOTAL_WEIGHT) return { verdict: 'BLIND', jurors: live.length, regime, sources: live.map((j) => j.id) };
  const consensus = weightedMedian(live.map((j) => ({ v: j.price, w: j.w })));
  const dispersion = weightedMedian(live.map((j) => ({ v: (Math.abs(j.price - consensus) / consensus) * 10000, w: j.w })));
  const ok = REGIME_TOLERANCE_BPS[regime] ?? REGIME_TOLERANCE_BPS.VOID;
  const verdict = dispersion <= ok ? 'AGREE' : dispersion <= 3 * ok ? 'SPLIT' : 'HUNG';
  return {
    verdict,
    consensus: Math.round(consensus * 10000) / 10000,
    dispersionBps: Math.round(dispersion * 10) / 10,
    dislocationBps: local > 0 ? Math.round(((local - consensus) / consensus) * 10000) : null,
    jurors: live.length,
    regime,
    sources: live.map((j) => j.id),
  };
}

export function jurorsFor({ regime, now, token, second }) {
  const out = [];
  const mult = Number(token?.multiplier);
  if (regime !== 'POLICED') return out;
  if (token?.refPrice > 0 && mult > 0 && token.refUpdatedAt) out.push({ id: 'reference', price: token.refPrice / mult, at: token.refUpdatedAt });
  if (second?.status === 'ok') out.push({ id: 'underlying', price: second.price, at: second.at });
  return out;
}

export function juryFor({ regime, now, token, second }) {
  const mult = Number(token?.multiplier) > 0 ? Number(token.multiplier) : 1;
  const local = token?.dexPrice > 0 ? token.dexPrice / mult : null;
  return jury({ jurors: jurorsFor({ regime, now, token, second }), local, regime, now });
}
