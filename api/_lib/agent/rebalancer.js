import { totalValue, positionValue } from './checks.js';

/**
 * A simple, deterministic portfolio agent: it nudges the portfolio toward equal weights across
 * the approved stocks, in small trades. It only PROPOSES. The policy engine decides.
 * Trade sizes scale with the wallet: the smallest trade is a small share of the portfolio, so a
 * wallet of a few dollars still gets proposals. An LLM agent can replace this later without
 * touching the engine.
 */
export function proposeRebalance({ state, mandate, now = state.now, cfg = {} }) {
  const { maxTradeUsd = 100, minTradeUsd = 10, cashTargetPct = 40, bandPct = 2 } = cfg;
  const total = totalValue(state);
  if (!(total > 0)) return null;
  const minTrade = Math.min(minTradeUsd, Math.max(0.25, total * 0.02));
  const n = mandate.allowlist.length;
  const targetPct = Math.min(mandate.maxPositionPct - 2, (100 - cashTargetPct) / n);

  let best = null;
  for (const a of mandate.allowlist) {
    const t = state.tokens[a.address];
    if (!t || !(t.refPrice > 0)) continue;
    const curPct = (positionValue(state, a.address) / total) * 100;
    const diff = targetPct - curPct;
    if (!best || Math.abs(diff) > Math.abs(best.diff)) best = { a, diff, curPct };
  }
  if (!best || Math.abs(best.diff) < bandPct) return null;

  const side = best.diff > 0 ? 'buy' : 'sell';
  if (side === 'sell' && positionValue(state, best.a.address) <= 0) return null;
  const amount = Math.min(maxTradeUsd, (Math.abs(best.diff) / 100) * total);
  if (amount < minTrade) return null;
  const amountUsd = Math.round(amount * 100) / 100;

  return {
    id: `rb-${now}`,
    side,
    token: best.a.address,
    amountUsd,
    kind: 'discretionary',
    rationale: `${best.a.symbol} is ${best.curPct.toFixed(1)}% of the portfolio against a ${targetPct.toFixed(1)}% target, so I will ${side} $${amountUsd}.`,
  };
}
