import test from 'node:test';
import assert from 'node:assert/strict';
import { isUsMarketOpen } from '../api/_lib/agent/calendar.js';

test('2027 holidays are closed', () => {
  assert.equal(isUsMarketOpen(Date.parse('2027-01-18T16:00:00Z')), false);
  assert.equal(isUsMarketOpen(Date.parse('2027-07-05T16:00:00Z')), false);
  assert.equal(isUsMarketOpen(Date.parse('2027-12-24T16:00:00Z')), false);
});

test('a normal 2027 weekday is open and the day after Thanksgiving closes early', () => {
  assert.equal(isUsMarketOpen(Date.parse('2027-01-19T16:00:00Z')), true);
  assert.equal(isUsMarketOpen(Date.parse('2027-11-26T17:30:00Z')), true);
  assert.equal(isUsMarketOpen(Date.parse('2027-11-26T19:30:00Z')), false);
});
