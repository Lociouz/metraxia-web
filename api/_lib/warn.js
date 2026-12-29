import { randomBytes } from 'node:crypto';
import { redis } from './store.js';
import { loadStocks } from './market.js';
import { keldrinCheck } from './keldrin.js';
import { secondPrice } from './second.js';
import { buildLiveState, createMultiplierTracker } from './agent/liveState.js';
import { isUsMarketOpen } from './agent/calendar.js';
import { CHECKS } from './agent/checks.js';
import { DEFAULTS } from './agent/mandate.js';
import { keldrinGuard, secondSourceGuard } from './agent/engine.js';
import { hashOf } from './agent/canonical.js';
import { signHex, signerFromEnv } from './agent/keys.js';

// A warning about the market for one stock trade. It needs no wallet, no owner rules and no key,
// and it never says whether the trade is allowed: the user decides.
const MARKET_CHECKS = ['token_state', 'reference_staleness', 'deviation', 'liquidity'];

export async function marketWarning({ side, ticker, amountUsd }) {
  const now = Date.now();
  const data = await loadStocks(globalThis.fetch, now);
  const stocks = data.stocks ?? [];
  const stock = stocks.find((s) => s.ticker === String(ticker).toUpperCase());
  if (!stock || !stock.address) return null;
  const tokens = stocks.filter((s) => s.address).map((s) => ({
    address: s.address, symbol: s.symbol ?? s.ticker, multiplier: s.multiplier, refPrice: s.refPrice, refUpdatedAt: s.refUpdatedAt, paused: s.paused,
  }));
  let history = {};
  try { history = JSON.parse((await redis(['GET', 'mx:mult'])) || '{}'); } catch { history = {}; }
  const marketOpen = isUsMarketOpen(now);
  const state = buildLiveState({
    now, tokens, marketOpen, balances: { cashUsd: 0, tokens: {} }, changedAt: createMultiplierTracker(history).snapshot().changedAt,
    allowAddrs: new Set([stock.address]), focusAddr: stock.address, market: { dexPrice: stock.dexPrice, poolDepthUsd: stock.liquidityUsd },
  });
  const [second, keldrin] = await Promise.all([secondPrice(stock.ticker, now), keldrinCheck(stock.address, { now })]);
  const token = { ...state.tokens?.[stock.address], second, keldrin };
  const proposal = { id: 'warn', side, token: stock.address, amountUsd };
  const ctx = { mandate: DEFAULTS, proposal, state: { ...state, tokens: { ...state.tokens, [stock.address]: token } }, now, addr: stock.address, token, allowed: true, amount: amountUsd };
  const results = CHECKS.filter((c) => MARKET_CHECKS.includes(c.id)).map((c) => {
    try { return c.run(ctx); }
    catch { return { id: c.id, status: 'error', message: `The "${c.id}" check failed to run.` }; }
  });
  results.push(secondSourceGuard(ctx), keldrinGuard(ctx));

  const unchecked = (r) => r.status === 'error' || r.status === 'skipped' || r.unchecked || r.code === 'DATA_MISSING';
  const warnings = results.filter((r) => !unchecked(r) && (r.status === 'block' || r.status === 'escalate'))
    .map((r) => ({ check: r.id, severity: r.status === 'block' ? 'high' : 'medium', message: r.message }));
  const notChecked = results.filter(unchecked).map((r) => ({ check: r.id, why: r.why ?? r.message }));
  const level = warnings.some((w) => w.severity === 'high') ? 'WARNING' : warnings.length ? 'CAUTION' : notChecked.length ? 'UNKNOWN' : 'CLEAR';

  const body = JSON.parse(JSON.stringify({
    kind: 'market_warning',
    id: randomBytes(8).toString('hex'),
    ts: now,
    level,
    marketOpen,
    trade: { side, symbol: stock.ticker, token: stock.address, amountUsd },
    warnings,
    notChecked,
    checked: results.filter((r) => !unchecked(r) && r.status !== 'na').map((r) => r.id),
  }));
  const signer = signerFromEnv();
  const hash = hashOf(body);
  return { level, marketOpen, warnings, notChecked, signerPublicKey: signer.publicHex, receipt: { ...body, hash, sig: signHex(signer.privateKey, hash) } };
}
