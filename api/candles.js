import { WATCH, fetchPriced, getJson, loadTokens, pickWatchlist } from './_lib/market.js';

export const config = { maxDuration: 30 };

const GT = 'https://api.geckoterminal.com/api/v2/networks/base';

// Each timeframe is one candle size and how many of them to draw.
const FRAMES = {
  '15m': { path: 'minute', aggregate: 15, limit: 96 },
  '1H': { path: 'hour', aggregate: 1, limit: 96 },
  '4H': { path: 'hour', aggregate: 4, limit: 90 },
  '1D': { path: 'day', aggregate: 1, limit: 90 },
};

// The pool for each stock changes rarely, so it is remembered for ten minutes.
let known = { at: 0, map: {} };

async function poolFor(ticker) {
  if (Date.now() - known.at < 10 * 60 * 1000 && known.map[ticker]) return known.map[ticker];
  const tokens = await loadTokens();
  const watch = pickWatchlist(tokens);
  const addrs = watch.map((w) => String(w.token.contract_address).toLowerCase());
  const priced = await fetchPriced(addrs);
  const map = {};
  watch.forEach((w, i) => {
    const p = priced[addrs[i]] ?? {};
    map[w.ticker] = { address: addrs[i], poolAddress: p.poolAddress, poolName: p.poolName, dex: p.dex, liquidityUsd: p.liquidityUsd };
  });
  known = { at: Date.now(), map };
  return map[ticker];
}

const clean = (list) => (Array.isArray(list) ? list : [])
  .map((c) => ({ t: Number(c[0]) * 1000, o: Number(c[1]), h: Number(c[2]), l: Number(c[3]), c: Number(c[4]), v: Number(c[5]) }))
  .filter((c) => [c.t, c.o, c.h, c.l, c.c].every(Number.isFinite))
  .map((c) => ({ ...c, v: Number.isFinite(c.v) ? c.v : 0 }))
  .sort((a, b) => a.t - b.t);

async function ohlcv(pool, frame, tokenAddress) {
  const base = `${GT}/pools/${pool}/ohlcv/${frame.path}?aggregate=${frame.aggregate}&limit=${frame.limit}&include_empty_intervals=true`;
  try {
    // Asking for the stock token keeps the price in dollars per share even if the pool lists it second.
    const j = await getJson(`${base}&token=${tokenAddress}`);
    return clean(j.data?.attributes?.ohlcv_list);
  } catch {
    const j = await getJson(base);
    return clean(j.data?.attributes?.ohlcv_list);
  }
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  const ticker = String(req.query?.ticker ?? '').toUpperCase();
  const tf = String(req.query?.tf ?? '1H');
  if (!WATCH.includes(ticker) || !FRAMES[tf]) return res.status(400).json({ ok: false, error: 'Unknown stock or timeframe.' });
  try {
    const p = await poolFor(ticker);
    if (!p || !p.poolAddress) {
      res.setHeader('cache-control', 'no-store');
      return res.status(200).json({ ok: true, ticker, tf, candles: [], note: 'No trading pool was found for this stock on Base right now.' });
    }
    const candles = await ohlcv(p.poolAddress, FRAMES[tf], p.address);
    res.setHeader('cache-control', 's-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({
      ok: true,
      ticker,
      tf,
      address: p.address,
      pool: { name: p.poolName, dex: p.dex, address: p.poolAddress, liquidityUsd: p.liquidityUsd },
      candles,
    });
  } catch (e) {
    res.setHeader('cache-control', 'no-store');
    return res.status(502).json({ ok: false, error: 'Could not load candles: ' + String((e && e.message) || e) });
  }
}
