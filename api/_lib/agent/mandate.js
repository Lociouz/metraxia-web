import { hashOf } from './canonical.js';

/**
 * DEFAULT THRESHOLDS ARE PLACEHOLDERS.
 * They exist so the agent runs. Tune them against real Base data before you describe
 * any of them as "the" right value.
 */
export const DEFAULTS = {
  maxPositionPct: 20,
  approvalAboveUsd: 500,
  hardTradeLimitUsd: 5000,
  priceFloors: {}, // token address -> USD per SHARE (underlying), not per token
  rebalance: { everyDays: 7 },
  reference: { maxAgeOpenSec: 1800 },
  deviation: { openBps: 100, closedBps: 400 },
  offHours: { sizeCapUsd: 250, impactFactor: 0.5 },
  liquidity: { maxImpactBps: 100 },
  corporateAction: { blockWindowSec: 3600, instantChangeLookbackSec: 3600 },
  approvalTtlSec: 900,
  jurisdictionAttested: false,
  halted: false,
};

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

export function validateMandate(m) {
  const errors = [];
  if (!m.owner || typeof m.owner !== 'string') errors.push('owner is required');
  if (!Array.isArray(m.allowlist) || m.allowlist.length === 0) errors.push('allowlist needs at least one token');
  else {
    for (const a of m.allowlist) {
      if (!a.address || !/^0x[0-9a-fA-F]+$/.test(a.address)) errors.push(`allowlist entry ${a.symbol ?? '?'} needs a hex address`);
      if (!a.symbol) errors.push('allowlist entry needs a display symbol');
    }
  }
  if (!isNum(m.maxPositionPct) || m.maxPositionPct <= 0 || m.maxPositionPct > 100) errors.push('maxPositionPct must be between 0 and 100');
  if (!isNum(m.approvalAboveUsd) || m.approvalAboveUsd < 0) errors.push('approvalAboveUsd must be a number >= 0');
  if (!isNum(m.hardTradeLimitUsd) || m.hardTradeLimitUsd <= 0) errors.push('hardTradeLimitUsd must be a number > 0');
  if (isNum(m.approvalAboveUsd) && isNum(m.hardTradeLimitUsd) && m.approvalAboveUsd > m.hardTradeLimitUsd) {
    errors.push('approvalAboveUsd cannot exceed hardTradeLimitUsd');
  }
  return errors;
}

/** Build an immutable, hashed, versioned mandate. Throws on invalid input (fail closed). */
export function createMandate(input, version = 1) {
  const merged = {
    ...DEFAULTS,
    ...input,
    rebalance: { ...DEFAULTS.rebalance, ...(input.rebalance ?? {}) },
    reference: { ...DEFAULTS.reference, ...(input.reference ?? {}) },
    deviation: { ...DEFAULTS.deviation, ...(input.deviation ?? {}) },
    offHours: { ...DEFAULTS.offHours, ...(input.offHours ?? {}) },
    liquidity: { ...DEFAULTS.liquidity, ...(input.liquidity ?? {}) },
    corporateAction: { ...DEFAULTS.corporateAction, ...(input.corporateAction ?? {}) },
    priceFloors: Object.fromEntries(
      Object.entries(input.priceFloors ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
    ),
    allowlist: (input.allowlist ?? []).map((a) => ({ ...a, address: String(a.address).toLowerCase() })),
  };
  const errors = validateMandate(merged);
  if (errors.length) throw new Error('Invalid mandate: ' + errors.join('; '));
  const hash = hashOf(merged);
  return Object.freeze({ ...merged, version, hash });
}
