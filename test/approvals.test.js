import test from 'node:test';
import assert from 'node:assert/strict';
import { tradeHashOf } from '../api/_lib/agent/approvals.js';

const trade = { id: 'a', side: 'buy', token: '0x' + '1'.repeat(40), amountUsd: 10 };
const base = tradeHashOf(trade, 1, 1000, 'n1');

test('a signature for one trade cannot release another', () => {
  assert.notEqual(base, tradeHashOf({ ...trade, amountUsd: 11 }, 1, 1000, 'n1'));
  assert.notEqual(base, tradeHashOf({ ...trade, side: 'sell' }, 1, 1000, 'n1'));
  assert.notEqual(base, tradeHashOf({ ...trade, token: '0x' + '2'.repeat(40) }, 1, 1000, 'n1'));
});

test('an approval is tied to its expiry, mandate version and nonce', () => {
  assert.notEqual(base, tradeHashOf(trade, 1, 2000, 'n1'));
  assert.notEqual(base, tradeHashOf(trade, 2, 1000, 'n1'));
  assert.notEqual(base, tradeHashOf(trade, 1, 1000, 'n2'));
});
