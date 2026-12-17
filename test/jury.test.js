import test from 'node:test';
import assert from 'node:assert/strict';
import { jury, juryFor, freshness, weightedMedian } from '../api/_lib/jury.js';
import { regimeAt } from '../api/_lib/agent/calendar.js';

const NOW = Date.parse('2026-12-16T16:00:00Z');
const j = (id, price, ageMs = 0) => ({ id, price, at: NOW - ageMs });

test('freshness falls from 1 to 0', () => {
  assert.equal(freshness(60 * 1000), 1);
  assert.equal(freshness(60 * 60 * 1000), 0);
  assert.ok(freshness(30 * 60 * 1000) > 0 && freshness(30 * 60 * 1000) < 1);
});

test('weighted median averages the middle when weights tie', () => {
  assert.equal(weightedMedian([{ v: 100, w: 1 }, { v: 102, w: 1 }]), 101);
  assert.equal(weightedMedian([{ v: 1, w: 1 }, { v: 5, w: 1 }, { v: 9, w: 1 }]), 5);
});

test('two sources that agree give AGREE', () => {
  assert.equal(jury({ jurors: [j('a', 100), j('b', 100.1)], local: 100, regime: 'POLICED', now: NOW }).verdict, 'AGREE');
});

test('sources that differ give SPLIT and a large gap gives HUNG', () => {
  assert.equal(jury({ jurors: [j('a', 100), j('b', 101.5)], local: 100, regime: 'POLICED', now: NOW }).verdict, 'SPLIT');
  assert.equal(jury({ jurors: [j('a', 100), j('b', 110)], local: 100, regime: 'POLICED', now: NOW }).verdict, 'HUNG');
});

test('one source, or only stale sources, gives BLIND', () => {
  assert.equal(jury({ jurors: [j('a', 100)], regime: 'POLICED', now: NOW }).verdict, 'BLIND');
  assert.equal(jury({ jurors: [j('a', 100, 2 * 3600 * 1000), j('b', 100, 2 * 3600 * 1000)], regime: 'POLICED', now: NOW }).verdict, 'BLIND');
});

test('the same inputs always give the same answer', () => {
  const run = () => JSON.stringify(jury({ jurors: [j('a', 100), j('b', 100.3), j('c', 99.9, 600000)], local: 100.2, regime: 'POLICED', now: NOW }));
  assert.equal(run(), run());
});

test('off-hours the reference is never a juror', () => {
  const token = { refPrice: 100, multiplier: 1, refUpdatedAt: NOW, dexPrice: 100 };
  assert.equal(juryFor({ regime: 'VOID', now: NOW, token, second: { status: 'ok', price: 100, at: NOW } }).verdict, 'BLIND');
  assert.equal(juryFor({ regime: 'POLICED', now: NOW, token, second: { status: 'ok', price: 100, at: NOW } }).verdict, 'AGREE');
});

test('regimes follow the exchange calendar, including both clock changes', () => {
  assert.equal(regimeAt(Date.parse('2026-12-16T15:00:00Z')), 'POLICED');
  assert.equal(regimeAt(Date.parse('2026-12-16T21:30:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2026-12-16T11:00:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2026-12-16T03:00:00Z')), 'VOID');
  assert.equal(regimeAt(Date.parse('2026-12-19T15:00:00Z')), 'VOID');
  assert.equal(regimeAt(Date.parse('2027-01-18T15:00:00Z')), 'VOID');
  assert.equal(regimeAt(Date.parse('2026-12-24T18:30:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2027-03-12T14:30:00Z')), 'POLICED');
  assert.equal(regimeAt(Date.parse('2027-03-12T14:29:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2027-03-15T13:30:00Z')), 'POLICED');
  assert.equal(regimeAt(Date.parse('2027-03-15T13:29:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2027-11-05T13:30:00Z')), 'POLICED');
  assert.equal(regimeAt(Date.parse('2027-11-05T13:29:00Z')), 'EXTENDED');
  assert.equal(regimeAt(Date.parse('2027-11-08T14:30:00Z')), 'POLICED');
  assert.equal(regimeAt(Date.parse('2027-11-08T14:29:00Z')), 'EXTENDED');
});
