import test from 'node:test';
import assert from 'node:assert/strict';
import { replayMandate } from '../api/_lib/replay.js';

const day = 24 * 3600 * 1000;
const start = Date.parse('2026-09-01T00:00:00Z');
const series = (base) => Array.from({ length: 60 }, (_, i) => ({ t: start + i * day, c: base + (i % 5) }));

test('the replay runs the whole mandate over past prices', () => {
  const r = replayMandate({
    text: 'Hold AAPL, NVDA and TSLA. No single stock above 20%. Rebalance weekly. Ask me before any trade above $500.',
    candles: { AAPL: series(200), NVDA: series(150), TSLA: series(300) },
  });
  assert.ok(r.days >= 59);
  assert.equal(r.proposals, r.allowed + r.asked + r.blocked);
  assert.ok(r.proposals > 0);
  const sum = r.final.reduce((s, f) => s + f.pct, 0);
  assert.ok(Math.abs(sum - 100) < 0.5);
});

test('rules that cannot be read are refused', () => {
  assert.throws(() => replayMandate({ text: 'Buy everything at all times', candles: { AAPL: series(200) } }));
});
