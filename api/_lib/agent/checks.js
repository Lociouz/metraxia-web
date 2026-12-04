/**
 * The stock-specific check library. Every check is deterministic code: no model call,
 * no network call. Inputs come in through `state`, so the same checks run against
 * simulated data and live Base data.
 *
 * Statuses: pass | block | escalate | na (not applicable) | skipped (could not run)
 * Missing data FAILS CLOSED (block, code DATA_MISSING).
 */

const pass = (id, data) => ({ id, status: 'pass', data });
const na = (id, why) => ({ id, status: 'na', why });
const skipped = (id, why) => ({ id, status: 'skipped', why });
const block = (id, code, message, extra = {}) => ({ id, status: 'block', code, message, ...extra });
const escalate = (id, code, message, extra = {}) => ({ id, status: 'escalate', code, message, ...extra });

export const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const missing = (obj, fields) => fields.filter((f) => !isNum(obj?.[f]));

export function positionValue(state, addr) {
  const pos = state.portfolio?.positions?.[addr];
  const t = state.tokens?.[addr];
  if (!pos || !t) return 0;
  return pos.rawBalance * t.refPrice; // token reference price already includes the multiplier
}

export function totalValue(state) {
  let total = state.portfolio?.cashUsd ?? 0;
  for (const addr of Object.keys(state.portfolio?.positions ?? {})) total += positionValue(state, addr);
  return total;
}

const dataMissing = (id, fields) =>
  block(id, 'DATA_MISSING', `Required data is missing or unreadable (${fields.join(', ')}). Failing closed: no trade without it.`, { retry: 'later' });

export const CHECKS = [
  {
    id: 'halt',
    run: ({ mandate, halted }) =>
      mandate.halted || halted
        ? block('halt', 'HALTED', 'Trading is halted. Nothing executes until the owner resumes it.', { retry: 'never' })
        : pass('halt'),
  },
  {
    id: 'jurisdiction',
    run: ({ mandate }) =>
      mandate.jurisdictionAttested
        ? pass('jurisdiction')
        : block('jurisdiction', 'JURISDICTION_NOT_ATTESTED', 'The owner has not confirmed they are in an eligible jurisdiction, so trading is blocked.', { retry: 'never' }),
  },
  {
    id: 'allowlist',
    run: ({ mandate, proposal, token, allowed }) => {
      if (allowed) return pass('allowlist');
      const claim = String(proposal.symbolClaim ?? token?.symbol ?? '').toLowerCase();
      const twin = claim && mandate.allowlist.find((a) => a.symbol.toLowerCase() === claim);
      if (twin) {
        return block('allowlist', 'LOOKALIKE_TOKEN',
          `This contract is not the approved ${twin.symbol} token. It claims the same symbol but has a different address. Tokens are identified by address, never by ticker.`,
          { retry: 'never' });
      }
      return block('allowlist', 'NOT_ALLOWLISTED', 'This token is not on the owner\'s approved list.', { retry: 'never' });
    },
  },
  {
    id: 'funds',
    run: ({ proposal, state, addr, allowed, amount }) => {
      if (!allowed) return skipped('funds', 'token not allowlisted');
      if (proposal.side === 'buy') {
        const cash = state.portfolio?.cashUsd;
        if (!isNum(cash)) return dataMissing('funds', ['cashUsd']);
        return amount > cash
          ? block('funds', 'INSUFFICIENT_CASH', `Not enough cash: this buys ${usd(amount)} but only ${usd(cash)} is available.`, { retry: 'never', suggestion: { maxAmountUsd: Math.max(0, cash) } })
          : pass('funds');
      }
      const held = positionValue(state, addr);
      return amount > held
        ? block('funds', 'INSUFFICIENT_POSITION', `This sells ${usd(amount)} but only ${usd(held)} of this token is held.`, { retry: 'never', suggestion: { maxAmountUsd: held } })
        : pass('funds');
    },
  },
  {
    id: 'token_state',
    run: ({ mandate, state, token, allowed, now }) => {
      if (!allowed) return skipped('token_state', 'token not allowlisted');
      if (!token) return dataMissing('token_state', ['token record']);
      const win = mandate.corporateAction.blockWindowSec * 1000;
      if (token.paused) return block('token_state', 'TOKEN_PAUSED', 'This token is paused by its issuer. No trading until it resumes.', { retry: 'later' });
      if (token.announcementOpenUntil && now < token.announcementOpenUntil) {
        return block('token_state', 'CORP_ACTION_OPEN',
          'A corporate action is in progress for this stock. The reference price is frozen during it, so trading waits until it clears.',
          { retry: 'later', retryAfterMs: token.announcementOpenUntil - now });
      }
      if (token.multiplierEffectiveAt && Math.abs(now - token.multiplierEffectiveAt) <= win) {
        return block('token_state', 'CORP_ACTION_WINDOW',
          'A multiplier update (split or dividend) is about to take effect or has just taken effect. Trading waits until the window passes.',
          { retry: 'later', retryAfterMs: token.multiplierEffectiveAt + win - now });
      }
      if (token.instantChangeAt && now - token.instantChangeAt <= mandate.corporateAction.instantChangeLookbackSec * 1000) {
        return escalate('token_state', 'INSTANT_MULTIPLIER_CHANGE',
          'The issuer changed this token\'s multiplier with no advance notice. The owner must review before any trade.');
      }
      return pass('token_state');
    },
  },
  {
    id: 'reference_staleness',
    run: ({ mandate, state, token, allowed, now }) => {
      if (!allowed) return skipped('reference_staleness', 'token not allowlisted');
      const m = missing(token, ['refPrice', 'refUpdatedAt']);
      if (m.length) return dataMissing('reference_staleness', m);
      const ageSec = Math.round((now - token.refUpdatedAt) / 1000);
      if (!state.marketOpen) return pass('reference_staleness', { mode: 'market_closed', ageSec, note: 'stale by design while the market is closed; off-hours limits apply' });
      return ageSec > mandate.reference.maxAgeOpenSec
        ? block('reference_staleness', 'REF_STALE', `The reference price is ${Math.round(ageSec / 60)} minutes old while the market is open (limit ${Math.round(mandate.reference.maxAgeOpenSec / 60)}). Waiting for a fresh one.`, { retry: 'later', retryAfterMs: 5 * 60 * 1000 })
        : pass('reference_staleness', { mode: 'market_open', ageSec });
    },
  },
  {
    id: 'deviation',
    run: ({ mandate, state, token, allowed }) => {
      if (!allowed) return skipped('deviation', 'token not allowlisted');
      const m = missing(token, ['refPrice', 'dexPrice']);
      if (m.length) return dataMissing('deviation', m);
      const devBps = Math.round((Math.abs(token.dexPrice - token.refPrice) / token.refPrice) * 10000);
      const tol = state.marketOpen ? mandate.deviation.openBps : mandate.deviation.closedBps;
      return devBps > tol
        ? block('deviation', 'DEVIATION_TOO_HIGH', `The market price is ${(devBps / 100).toFixed(2)}% away from the reference price (limit ${(tol / 100).toFixed(2)}% ${state.marketOpen ? 'while open' : 'while closed'}). Waiting for them to converge.`, { retry: 'later', retryAfterMs: 15 * 60 * 1000, data: { devBps, tol } })
        : pass('deviation', { devBps, tol });
    },
  },
  {
    id: 'off_hours_size',
    run: ({ mandate, state, allowed, amount }) => {
      if (!allowed) return skipped('off_hours_size', 'token not allowlisted');
      if (state.marketOpen) return na('off_hours_size', 'market is open');
      const cap = mandate.offHours.sizeCapUsd;
      return amount > cap
        ? block('off_hours_size', 'OFFHOURS_SIZE_CAP', `The market is closed, so single trades are capped at ${usd(cap)}. This one is ${usd(amount)}.`, { retry: 'now', suggestion: { maxAmountUsd: cap } })
        : pass('off_hours_size', { cap });
    },
  },
  {
    id: 'liquidity',
    run: ({ mandate, state, token, allowed, amount }) => {
      if (!allowed) return skipped('liquidity', 'token not allowlisted');
      const m = missing(token, ['poolDepthUsd']);
      if (m.length) return dataMissing('liquidity', m);
      const factor = state.marketOpen ? 1 : mandate.offHours.impactFactor;
      const maxBps = mandate.liquidity.maxImpactBps * factor;
      // Rough estimate. Replace with a real router quote on live data.
      const impactBps = (amount / token.poolDepthUsd) * 10000;
      const maxAmount = (maxBps / 10000) * token.poolDepthUsd;
      return impactBps > maxBps
        ? block('liquidity', 'LIQUIDITY_IMPACT', `This trade would move the price about ${(impactBps / 100).toFixed(2)}% in a pool this size (limit ${(maxBps / 100).toFixed(2)}%).`, { retry: 'now', suggestion: { maxAmountUsd: Math.floor(maxAmount) } })
        : pass('liquidity', { impactBps: Math.round(impactBps), maxBps });
    },
  },
  {
    id: 'position_cap',
    run: ({ mandate, proposal, state, addr, allowed, amount }) => {
      if (!allowed) return skipped('position_cap', 'token not allowlisted');
      if (proposal.side !== 'buy') return na('position_cap', 'sells reduce exposure');
      const total = totalValue(state);
      if (!(total > 0)) return dataMissing('position_cap', ['portfolio value']);
      const current = positionValue(state, addr);
      const pct = ((current + amount) / total) * 100;
      const maxUsd = (mandate.maxPositionPct / 100) * total - current;
      return pct > mandate.maxPositionPct
        ? block('position_cap', 'POSITION_CAP', `This would put ${pct.toFixed(1)}% of the portfolio in one stock (limit ${mandate.maxPositionPct}%).`, { retry: 'now', suggestion: { maxAmountUsd: Math.max(0, Math.floor(maxUsd)) }, data: { pct } })
        : pass('position_cap', { pct: Number(pct.toFixed(1)) });
    },
  },
  {
    id: 'price_floor',
    run: ({ mandate, proposal, token, addr, allowed }) => {
      if (!allowed) return skipped('price_floor', 'token not allowlisted');
      if (proposal.side !== 'sell') return na('price_floor', 'only applies to sells');
      const floor = mandate.priceFloors[addr];
      if (floor === undefined) return na('price_floor', 'no floor set for this stock');
      const m = missing(token, ['dexPrice', 'multiplier']);
      if (m.length) return dataMissing('price_floor', m);
      const perShare = token.dexPrice / token.multiplier; // floors are per share, tokens are per multiplier-adjusted unit
      return perShare < floor
        ? block('price_floor', 'PRICE_FLOOR', `The sale price works out to ${usd(perShare)} per share, below the owner's floor of ${usd(floor)}.`, { retry: 'later', data: { perShare, floor, multiplier: token.multiplier } })
        : pass('price_floor', { perShare });
    },
  },
  {
    id: 'trade_limit',
    run: ({ mandate, amount }) =>
      amount > mandate.hardTradeLimitUsd
        ? block('trade_limit', 'TRADE_LIMIT', `Single trades above ${usd(mandate.hardTradeLimitUsd)} are never allowed, even with approval.`, { retry: 'now', suggestion: { maxAmountUsd: mandate.hardTradeLimitUsd } })
        : pass('trade_limit'),
  },
  {
    id: 'rebalance_cooldown',
    run: ({ mandate, proposal, state, now }) => {
      if (proposal.kind !== 'rebalance') return na('rebalance_cooldown', 'not a rebalance');
      const last = state.lastRebalanceAt;
      if (!isNum(last)) return pass('rebalance_cooldown', { note: 'no previous rebalance' });
      const gap = mandate.rebalance.everyDays * 86400000;
      return now - last < gap
        ? block('rebalance_cooldown', 'REBALANCE_TOO_SOON', `The last rebalance was less than ${mandate.rebalance.everyDays} days ago.`, { retry: 'later', retryAfterMs: last + gap - now })
        : pass('rebalance_cooldown');
    },
  },
  {
    id: 'approval_threshold',
    run: ({ mandate, amount }) =>
      amount > mandate.approvalAboveUsd
        ? escalate('approval_threshold', 'APPROVAL_REQUIRED', `Trades above ${usd(mandate.approvalAboveUsd)} need the owner's approval. This one is ${usd(amount)}.`)
        : pass('approval_threshold'),
  },
];
