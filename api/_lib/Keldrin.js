import { createHash } from 'node:crypto';
import { redis } from './store.js';

const BASE = 'https://usekeldrin.co/v1/assets/';
const TIMEOUT_MS = 4000;
const CACHE_MS = 20000;
const KEEP_S = 30 * 24 * 3600;
const cache = new Map();

export function compactKeldrin(body, text) {
  const d = body && body.data;
  if (!d || !Array.isArray(d.checks)) return { status: 'error' };
  const by = Object.fromEntries(d.checks.map((c) => [c.id, c]));
  return {
    status: 'ok',
    digest: createHash('sha256').update(text).digest('hex'),
    checkedAt: d.checked_at,
    overall: d.status,
    coverage: d.coverage_level,
    counts: d.counts,
    checks: d.checks.map((c) => [c.id, c.result, c.code]),
    evidence: {
      feed: by.nav_feed?.evidence?.feed,
      roundId: by.nav_feed?.evidence?.round_id,
      pool: by.dex_price?.evidence?.pool,
      dexBlock: by.dex_price?.evidence?.block,
      identityBlock: by.identity?.evidence?.observed_block,
      navUpdatedAt: by.nav_freshness?.evidence?.updated_at,
      depth2pctUsd: by.liquidity?.evidence?.depth_2pct_usd,
      gapPct: by.nav_dex_gap?.evidence?.gap_pct,
      multiplierWad: by.multiplier?.evidence?.multiplier_wad,
    },
  };
}

export async function keldrinCheck(address, { now = Date.now(), f = globalThis.fetch } = {}) {
  const key = String(address).toLowerCase();
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit.value;
  let value;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const r = await f(`${BASE}${key}/check`, { headers: { 'x-keldrin-client': 'metraxia' }, signal: stop.signal });
    if (!r.ok) throw new Error('http ' + r.status);
    const text = await r.text();
    value = compactKeldrin(JSON.parse(text), text);
    if (value.status === 'ok') {
      try { await redis(['SET', `mx:kld:${value.digest}`, text, 'EX', String(KEEP_S)]); } catch { /* the check still counts without a stored copy */ }
    }
  } catch {
    value = { status: 'error' };
  } finally {
    clearTimeout(timer);
  }
  cache.set(key, { at: now, value });
  return value;
}
