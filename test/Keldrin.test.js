import test from 'node:test';
import assert from 'node:assert/strict';
import { compactKeldrin } from '../api/_lib/keldrin.js';
import { keldrinGuard } from '../api/_lib/agent/engine.js';

const row = (id, result, code, evidence = {}) => ({ id, result, code, detail: '', observed_at: '2026-12-18T21:26:21Z', evidence });
const sample = {
  data: {
    token: '0xb2000000000000000000002D0BA3164cc74f58B7', symbol: 'GOOGLc', status: 'review_required', coverage_level: 'full', checked_at: '2026-12-19T15:27:12.958Z',
    counts: { pass: 7, review: 1, fail: 0, unknown: 0, info: 2 },
    checks: [
      row('identity', 'pass', 'identity_verified', { observed_block: '72193983' }),
      row('issuance', 'pass', 'issued'),
      row('nav_feed', 'pass', 'nav_feed_verified', { feed: '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2', round_id: '36893488147419104503' }),
      row('nav_freshness', 'pass', 'nav_held_market_closed', { nav: '284.06555019', updated_at: '2026-12-18T23:02:39.000Z' }),
      row('market_session', 'review', 'market_closed'),
      row('dex_price', 'pass', 'dex_price_verified', { pool: '0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3', block: '72518287' }),
      row('nav_dex_gap', 'pass', 'gap_within_threshold', { gap_pct: 0.8621 }),
      row('liquidity', 'info', 'liquidity_measured', { depth_2pct_usd: 1051834 }),
      row('corporate_action', 'pass', 'no_corporate_action_soon'),
      row('multiplier', 'info', 'multiplier_reported', { multiplier_wad: '1000847529989050050' }),
    ],
  },
};
const text = JSON.stringify(sample);
const ok = compactKeldrin(sample, text);
const buy = { side: 'buy' };
const withCode = (id, result, code) => ({ ...ok, checks: [...ok.checks.filter((c) => c[0] !== id), [id, result, code]] });

test('the answer is reduced to a compact record with a hash of the full text', () => {
  assert.equal(ok.status, 'ok');
  assert.equal(ok.digest.length, 64);
  assert.equal(ok.evidence.feed, '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2');
  assert.equal(ok.evidence.roundId, '36893488147419104503');
  assert.equal(ok.evidence.depth2pctUsd, 1051834);
});

test('a closed market on its own does not hold a buy back', () => {
  assert.equal(keldrinGuard({ token: { keldrin: ok }, proposal: buy }).status, 'pass');
});

test('a coming dividend asks the owner', () => {
  const g = keldrinGuard({ token: { keldrin: withCode('corporate_action', 'review', 'corporate_action_within_window') }, proposal: buy });
  assert.equal(g.status, 'escalate');
});

test('an undated announced action asks the owner', () => {
  assert.equal(keldrinGuard({ token: { keldrin: withCode('corporate_action', 'review', 'corporate_action_announced_undated') }, proposal: buy }).status, 'escalate');
});

test('a wrong identity blocks a buy but never a sell', () => {
  const bad = withCode('identity', 'fail', 'identity_mismatch');
  assert.equal(keldrinGuard({ token: { keldrin: bad }, proposal: buy }).status, 'block');
  assert.equal(keldrinGuard({ token: { keldrin: bad }, proposal: { side: 'sell' } }).status, 'na');
});

test('no answer from Keldrin means the owner decides, never an automatic pass', () => {
  const g = keldrinGuard({ token: { keldrin: { status: 'error' } }, proposal: buy });
  assert.equal(g.status, 'escalate');
  assert.equal(g.unchecked, true);
});

test('unknown facts mean the owner decides, never an automatic pass', () => {
  const g = keldrinGuard({ token: { keldrin: withCode('liquidity', 'unknown', 'liquidity_unknown') }, proposal: buy });
  assert.equal(g.status, 'escalate');
  assert.equal(g.unchecked, true);
});

test('a bad answer shape is an error', () => {
  assert.equal(compactKeldrin({ nope: 1 }, '{}').status, 'error');
});
