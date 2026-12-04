import { hashOf } from './canonical.js';

/**
 * The hash the owner signs. It binds the exact trade: token, side, amount, limit,
 * mandate version, expiry and a nonce. A signature for one trade cannot release another.
 */
export function tradeHashOf(proposal, mandateVersion, expiresAt, nonce) {
  return hashOf({
    type: 'metraxia.trade.v1',
    proposalId: proposal.id,
    kind: proposal.kind ?? 'discretionary',
    side: proposal.side,
    token: String(proposal.token).toLowerCase(),
    amountUsd: proposal.amountUsd,
    limitPrice: proposal.limitPrice ?? null,
    mandateVersion,
    expiresAt,
    nonce,
  });
}

/** Message the owner signs to lift a halt. Raising authority always needs the owner. */
export function resumeMessageOf(haltedAt, mandateHash) {
  return hashOf({ type: 'metraxia.resume.v1', haltedAt, mandateHash });
}
