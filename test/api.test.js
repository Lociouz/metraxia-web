import test from 'node:test';
import assert from 'node:assert/strict';
import { pickWatchlist, usMarket, loadStocks, loadTape } from '../api/_lib/market.js';
import receipts from '../api/receipts.js';

const mkRes = () => { const r = { code: 200, headers: {}, body: undefined, setHeader(k, v) { r.headers[k] = v; }, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; }, end() { return r; } }; return r; };

test('watchlist matches tickers with or without the trailing c', () => {
  const w = pickWatchlist([{ symbol: 'AAPLc', contract_address: '0xA' }, { symbol: 'NVDA', contract_address: '0xB' }, { symbol: 'XYZc', contract_address: '0xC' }]);
  assert.deepEqual(w.map((x) => x.ticker), ['AAPL', 'NVDA']);
});

test('market hours in New York time', () => {
  assert.equal(usMarket(Date.UTC(2026, 10, 20, 15, 0)).open, true);   // Fri 10:00 ET
  const sat = usMarket(Date.UTC(2026, 10, 21, 15, 0));                 // Sat
  assert.equal(sat.open, false);
  assert.equal(sat.nextOpenLabel, 'Mon 9:30 AM ET');
  assert.equal(usMarket(Date.UTC(2026, 10, 20, 23, 0)).nextOpenLabel, 'Mon 9:30 AM ET'); // Fri 6pm ET
});

const fakeFetch = async (url) => {
  const u = String(url);
  const ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (u.includes('tokenized-stocks')) return ok({ tokens: [{ symbol: 'AAPLc', name: 'Apple', contract_address: '0xAA', multiplier: '1', nav_price: '200', nav_price_updated_at: '2026-11-20T14:00:00Z' }] });
  if (u.includes('/tokens/multi/')) return ok({ data: [{ attributes: { address: '0xaa', price_usd: '202' }, relationships: { top_pools: { data: [{ id: 'base_p1' }] } } }], included: [{ id: 'base_p1', attributes: { address: '0xp1', name: 'AAPLc / USDC', reserve_in_usd: '90000', price_change_percentage: { h24: '1.5' } }, relationships: { dex: { data: { id: 'aerodrome-base' } } } }] });
  if (u.includes('/ohlcv/')) return ok({ data: { attributes: { ohlcv_list: [[200, 0, 0, 0, 12], [100, 0, 0, 0, 10]] } } });
  if (u.includes('/trades')) return ok({ data: [{ attributes: { kind: 'buy', volume_in_usd: '84000', block_timestamp: '2026-11-20T14:05:00Z', tx_hash: '0xt' } }, { attributes: { kind: 'sell', volume_in_usd: '10', block_timestamp: '2026-11-20T14:06:00Z' } }] });
  throw new Error('unexpected ' + u);
};

test('stocks: gap, 24h change and trend come from real fields', async () => {
  const d = await loadStocks(fakeFetch, Date.UTC(2026, 10, 20, 15, 0));
  const s = d.stocks[0];
  assert.equal(s.ticker, 'AAPL');
  assert.equal(s.dexPrice, 202);
  assert.equal(s.change24h, 1.5);
  assert.equal(Math.round(s.gapPct * 100) / 100, 1);
  assert.deepEqual(s.trend, [10, 12]);
});

test('tape keeps only large trades and names the venue', async () => {
  const t = await loadTape(fakeFetch);
  assert.equal(t.trades.length, 1);
  assert.equal(t.trades[0].venue, 'Aerodrome');
  assert.equal(t.trades[0].usd, 84000);
});

test('receipts: refuses writes without the key, stays idempotent, reports gaps', async () => {
  const db = { lists: {}, zset: {} };
  const realFetch = globalThis.fetch;
  process.env.KV_REST_API_URL = 'https://kv.test'; process.env.KV_REST_API_TOKEN = 't'; process.env.INGEST_KEY = 'k'.repeat(24);
  globalThis.fetch = async (_u, init) => {
    const [cmd, a, b, ...rest] = JSON.parse(init.body); let result = null;
    if (cmd === 'LLEN') result = (db.lists[a] ?? []).length;
    if (cmd === 'RPUSH') { db.lists[a] = [...(db.lists[a] ?? []), b, ...rest]; result = db.lists[a].length; }
    if (cmd === 'ZADD') { db.zset[rest[0]] = b; result = 1; }
    if (cmd === 'ZREVRANGE') result = Object.keys(db.zset).slice(-1);
    if (cmd === 'LRANGE') result = (db.lists[a] ?? []).slice(Number(b));
    return { ok: true, status: 200, json: async () => ({ result }) };
  };
  try {
    const post = async (body, key = 'k'.repeat(24)) => { const r = mkRes(); await receipts({ method: 'POST', headers: { 'x-ingest-key': key }, body }, r); return r; };
    assert.equal((await post({ runId: 'run1', from: 0, receipts: [{ seq: 0 }] }, 'wrong')).code, 401);
    assert.equal((await post({ runId: 'run1', from: 0, receipts: [{ seq: 0 }, { seq: 1 }] })).body.count, 2);
    assert.equal((await post({ runId: 'run1', from: 0, receipts: [{ seq: 0 }, { seq: 1 }, { seq: 2 }] })).body.count, 3); // no duplicates
    const gap = await post({ runId: 'run1', from: 9, receipts: [{ seq: 9 }] });
    assert.equal(gap.code, 409); assert.equal(gap.body.have, 3);
    const g = mkRes(); await receipts({ method: 'GET', query: {}, headers: {} }, g);
    assert.equal(g.body.count, 3); assert.equal(g.body.receipts[2].seq, 2);
  } finally { globalThis.fetch = realFetch; }
});
