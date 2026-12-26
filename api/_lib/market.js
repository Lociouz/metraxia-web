// Real market data for the app. Sources:
//  - Base Tokenized Stocks API (reference price, multiplier, address)
//  - GeckoTerminal (onchain price, 24h change, hourly trend, large trades) for Base
import { redis, storeConfigured } from './store.js';

const CB = process.env.UPSTREAM_URL || 'https://api.coinbase.com/v1/tokenized-stocks';
const GT = 'https://api.geckoterminal.com/api/v2/networks/base';
export const WATCH = ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'GOOGL', 'AMZN'];

// The last good pool data is saved, so one refused request does not leave a price missing.
const SAVED_KEY = 'mx:market';
const POOL_MAX_AGE_MS = 2 * 60 * 1000;
const TREND_MAX_AGE_MS = 10 * 60 * 1000;

async function readSaved() {
  const empty = { pools: {}, trends: {} };
  if (!storeConfigured()) return empty;
  try { return { ...empty, ...JSON.parse((await redis(['GET', SAVED_KEY])) || '{}') }; }
  catch { return empty; }
}

async function writeSaved(saved) {
  if (!storeConfigured()) return;
  try { await redis(['SET', SAVED_KEY, JSON.stringify(saved)]); }
  catch { /* saving is only a backup */ }
}

const num = (v) => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export async function getJson(url, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return res.json();
}

export async function loadTokens(fetchImpl = globalThis.fetch) {
  const out = [];
  let pageToken = '';
  for (let i = 0; i < 10; i++) {
    const u = new URL(CB);
    u.searchParams.set('page_size', '500');
    if (pageToken) u.searchParams.set('page_token', pageToken);
    const body = await getJson(u.toString(), fetchImpl);
    out.push(...(body.tokens ?? []));
    pageToken = body.next_page_token;
    if (!pageToken) return out;
  }
  throw new Error('Tokenized Stocks API: too many pages');
}

/** Finds the watchlist tokens. Coinbase symbols end in a lowercase c (AAPLc), so both forms match. */
export function pickWatchlist(tokens) {
  const found = [];
  for (const ticker of WATCH) {
    const t = tokens.find((x) => String(x.symbol ?? '').toUpperCase() === ticker.toUpperCase())
      || tokens.find((x) => String(x.symbol ?? '') === `${ticker}c`);
    if (t && t.contract_address) found.push({ ticker, token: t });
  }
  return found;
}

/** US market hours: Mon-Fri 9:30-16:00 America/New_York. Holidays are not modelled. */
export function usMarket(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(nowMs));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const wd = get('weekday');
  const mins = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
  const weekday = !['Sat', 'Sun'].includes(wd);
  const open = weekday && mins >= 570 && mins < 960;
  // next open, as a label in New York time
  const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let nextLabel = 'Today 9:30 AM ET';
  if (!open) {
    if (weekday && mins < 570) nextLabel = 'Today 9:30 AM ET';
    else {
      const idx = order.indexOf(wd);
      const nextDay = idx >= 4 ? 'Mon' : order[idx + 1];
      nextLabel = `${nextDay} 9:30 AM ET`;
    }
  }
  return { open, nextOpenLabel: open ? null : nextLabel };
}


const DEX_LABELS = { 'aerodrome-base': 'Aerodrome', 'aerodrome-slipstream': 'Aerodrome', 'uniswap-v3-base': 'Uniswap', 'uniswap-v4-base': 'Uniswap', 'uniswap-v2-base': 'Uniswap' };
const dexLabel = (id) => DEX_LABELS[id] ?? (id ? String(id).replace(/-base$/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Base');

/** Onchain price, 24h change and top pool for each token address. Returns {} if the source is unreachable. */
export async function fetchPriced(addrs, fetchImpl = globalThis.fetch) {
  const priced = {};
  try {
    const j = await getJson(`${GT}/tokens/multi/${addrs.join(',')}?include=top_pools`, fetchImpl);
    const pools = {};
    for (const p of j.included ?? []) pools[p.id] = p;
    for (const d of j.data ?? []) {
      const a = String(d.attributes?.address ?? '').toLowerCase();
      const poolId = d.relationships?.top_pools?.data?.[0]?.id;
      const pool = poolId ? pools[poolId] : undefined;
      priced[a] = {
        dexPrice: num(d.attributes?.price_usd),
        change24h: num(pool?.attributes?.price_change_percentage?.h24),
        poolAddress: pool?.attributes?.address,
        poolName: pool?.attributes?.name,
        liquidityUsd: num(pool?.attributes?.reserve_in_usd),
        dex: dexLabel(pool?.relationships?.dex?.data?.id),
      };
    }
  } catch {
    return {};
  }
  return priced;
}

export async function loadStocks(fetchImpl = globalThis.fetch, nowMs = Date.now()) {
  const tokens = await loadTokens(fetchImpl);
  const watch = pickWatchlist(tokens);
  const market = usMarket(nowMs);
  if (!watch.length) return { marketOpen: market.open, nextOpenLabel: market.nextOpenLabel, stocks: [], note: 'No watchlist tokens found in the Tokenized Stocks API' };

  const addrs = watch.map((w) => String(w.token.contract_address).toLowerCase());
  const saved = await readSaved();
  const priced = await fetchPriced(addrs, fetchImpl);
  for (const a of addrs) {
    if (priced[a]?.dexPrice !== undefined && priced[a]?.liquidityUsd !== undefined) saved.pools[a] = { at: nowMs, v: priced[a] };
    else if (saved.pools[a] && nowMs - saved.pools[a].at < POOL_MAX_AGE_MS) priced[a] = saved.pools[a].v;
  }

  const closes = async (pa, path) => {
    const j = await getJson(`${GT}/pools/${pa}/ohlcv/${path}`, fetchImpl);
    const list = j.data?.attributes?.ohlcv_list ?? [];
    return [...list].sort((x, y) => x[0] - y[0]).map((c) => c[4]).filter((v) => Number.isFinite(v));
  };
  const trends = await Promise.all(addrs.map(async (a) => {
    const old = saved.trends[a];
    if (old && nowMs - old.at < TREND_MAX_AGE_MS) return old.v;
    const pa = priced[a]?.poolAddress;
    if (!pa) return old?.v ?? [];
    try {
      // Hourly closes with empty hours filled in, so quiet pools still draw a line.
      let pts = await closes(pa, 'hour?aggregate=1&limit=48&include_empty_intervals=true');
      if (pts.length < 2) pts = await closes(pa, 'day?aggregate=1&limit=14&include_empty_intervals=true');
      saved.trends[a] = { at: nowMs, v: pts };
      return pts;
    } catch {
      return old?.v ?? [];
    }
  }));
  await writeSaved(saved);

  const stocks = watch.map((w, i) => {
    const t = w.token;
    const a = addrs[i];
    const p = priced[a] ?? {};
    const refPrice = num(t.nav_price);
    const gapPct = p.dexPrice !== undefined && refPrice ? (Math.abs(p.dexPrice - refPrice) / refPrice) * 100 : undefined;
    return {
      ticker: w.ticker,
      symbol: t.symbol,
      name: t.name,
      address: a,
      multiplier: num(t.multiplier),
      refPrice,
      refUpdatedAt: t.nav_price_updated_at ? Date.parse(t.nav_price_updated_at) || undefined : undefined,
      paused: Array.isArray(t.paused_features) && t.paused_features.length > 0,
      dexPrice: p.dexPrice,
      change24h: p.change24h,
      gapPct,
      poolName: p.poolName,
      liquidityUsd: p.liquidityUsd,
      trend: trends[i],
    };
  });
  return { marketOpen: market.open, nextOpenLabel: market.nextOpenLabel, updatedAt: nowMs, stocks };
}

/** Large recent trades on Base for the watchlist pools. */
export async function loadTape(fetchImpl = globalThis.fetch, minUsd = 5000) {
  const tokens = await loadTokens(fetchImpl);
  const watch = pickWatchlist(tokens);
  const addrs = watch.map((w) => String(w.token.contract_address).toLowerCase());
  if (!addrs.length) return { trades: [] };
  const priced = await fetchPriced(addrs, fetchImpl);
  const trades = [];
  await Promise.all(watch.map(async (w, i) => {
    const p = priced[addrs[i]];
    if (!p?.poolAddress) return;
    try {
      const r = await getJson(`${GT}/pools/${p.poolAddress}/trades?trade_volume_in_usd_greater_than=${minUsd}`, fetchImpl);
      for (const t of r.data ?? []) {
        const at = t.attributes ?? {};
        const usd = num(at.volume_in_usd);
        if (usd === undefined || usd < minUsd) continue;
        trades.push({ ticker: w.ticker, side: at.kind === 'sell' ? 'sell' : 'buy', usd, venue: p.dex, time: Date.parse(at.block_timestamp) || undefined, tx: at.tx_hash });
      }
    } catch { /* one pool failing should not hide the others */ }
  }));
  trades.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  return { trades: trades.slice(0, 20) };
}
