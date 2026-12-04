/**
 * Builds the checks' `state` from live inputs. Pure functions: no network here.
 *
 * KNOWN LIMIT (say it plainly in the demo): corporate actions are detected AFTER the fact.
 * We see a multiplier change on the next poll and block trading for the configured window.
 * Advance notice needs onchain announcement events, which are not wired up yet.
 */

/** Remembers the last multiplier seen per token and when a change was first observed. */
export function createMultiplierTracker(snapshot = {}) {
  const last = { ...(snapshot.last ?? {}) };
  const changedAt = { ...(snapshot.changedAt ?? {}) };
  return {
    observe(addr, multiplier, now) {
      if (multiplier === undefined) return changedAt[addr] ?? null;
      const prev = last[addr];
      if (prev !== undefined && Math.abs(prev - multiplier) > 1e-12) changedAt[addr] = now;
      last[addr] = multiplier;
      return changedAt[addr] ?? null;
    },
    snapshot: () => ({ last: { ...last }, changedAt: { ...changedAt } }),
  };
}

export function buildLiveState({ now, tokens, allowAddrs, balances, market = null, focusAddr = null, changedAt = {}, lastRebalanceAt = null, marketOpen, halted = false }) {
  const toks = {};
  const positions = {};
  for (const t of tokens) {
    if (!allowAddrs.has(t.address)) continue;
    toks[t.address] = {
      symbol: t.symbol,
      multiplier: t.multiplier,
      refPrice: t.refPrice,
      refUpdatedAt: t.refUpdatedAt,
      paused: t.paused,
      multiplierEffectiveAt: changedAt[t.address] ?? null,
      announcementOpenUntil: null,
      instantChangeAt: null,
      dexPrice: undefined,
      poolDepthUsd: undefined,
    };
    const units = balances.tokens?.[t.address];
    if (units !== undefined && units > 0) positions[t.address] = { rawBalance: units };
  }
  if (focusAddr && market && toks[focusAddr]) {
    toks[focusAddr].dexPrice = market.dexPrice;
    toks[focusAddr].poolDepthUsd = market.poolDepthUsd;
  }
  return { now, marketOpen, halted, lastRebalanceAt, portfolio: { cashUsd: balances.cashUsd, positions }, tokens: toks };
}
