import test from 'node:test';
import assert from 'node:assert/strict';
import { compileMandate } from '../src/app/compile.js';
import { createMandate } from '../api/_lib/agent/mandate.js';
import { evaluate } from '../api/_lib/agent/engine.js';

const ADDR = '0x' + '1'.repeat(40);
const NOW = Date.parse('2026-12-15T16:00:00Z');
const { mandateInput } = compileMandate('Hold AAPL. No single stock above 20%. Ask me before any trade above $500.', { registry: { AAPL: ADDR } });
const mandate = createMandate({ ...mandateInput, owner: '0x' + '2'.repeat(40), jurisdictionAttested: true }, 1);

const run = (token = {}, extra = {}) => evaluate({
  mandate,
  proposal: { id: 't', side: 'buy', token: ADDR, amountUsd: 10 },
  state: {
    now: NOW,
    marketOpen: true,
    portfolio: { cashUsd: 1000, positions: {} },
    tokens: { [ADDR]: { symbol: 'AAPLc', multiplier: 1, refPrice: 100, refUpdatedAt: NOW, paused: false, dexPrice: 100, poolDepthUsd: 1000000, ...token } },
  },
  ...extra,
});
const codes = (d) => d.reasons.map((r) => r.code);

test('a normal small trade is allowed', () => {
  assert.equal(run().verdict, 'approve');
});

test('a stale price blocks', () => {
  const d = run({ refUpdatedAt: NOW - 24 * 3600 * 1000 });
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('REF_STALE'));
});

test('a data outage blocks', () => {
  const d = run({ dexPrice: undefined, poolDepthUsd: undefined });
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('DATA_MISSING'));
});

test('halt blocks', () => {
  const d = run({}, { halted: true });
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('HALTED'));
});

test('a paused token blocks', () => {
  const d = run({ paused: true });
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('TOKEN_PAUSED'));
});

const second = (price, at = NOW) => run({ second: { status: 'ok', price, at } });

test('two prices that agree stay allowed', () => {
  assert.equal(second(100).verdict, 'approve');
});

test('two prices that differ a little ask the owner', () => {
  const d = second(103);
  assert.equal(d.verdict, 'escalate');
  assert.ok(codes(d).includes('SECOND_SOURCE_DISAGREES'));
});

test('two prices that differ a lot block', () => {
  const d = second(110);
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('SECOND_SOURCE_DISAGREES'));
});

test('an unanswered second source is reported, not guessed', () => {
  const d = run({ second: { status: 'error' } });
  assert.equal(d.verdict, 'approve');
  assert.ok(d.coverage.notRun.some((x) => x.id === 'second_source'));
});

const keldrinRow = (id, result, code) => [id, result, code];

test('a Keldrin failure blocks a buy', () => {
  const d = run({ keldrin: { status: 'ok', overall: 'verification_failed', checks: [keldrinRow('identity', 'fail', 'identity_mismatch')] } });
  assert.equal(d.verdict, 'block');
  assert.ok(codes(d).includes('KELDRIN_BLOCK'));
});

test('a Keldrin review item asks the owner', () => {
  const d = run({ keldrin: { status: 'ok', overall: 'review_required', checks: [keldrinRow('corporate_action', 'review', 'corporate_action_within_window')] } });
  assert.equal(d.verdict, 'escalate');
  assert.ok(codes(d).includes('KELDRIN_REVIEW'));
});

test('Keldrin being unreachable asks the owner and is listed as not run', () => {
  const d = run({ keldrin: { status: 'error' } });
  assert.equal(d.verdict, 'escalate');
  assert.ok(codes(d).includes('KELDRIN_UNCHECKED'));
  assert.ok(d.coverage.notRun.some((x) => x.id === 'keldrin'));
  assert.ok(!d.coverage.ran.includes('keldrin'));
});
