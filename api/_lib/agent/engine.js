import { randomBytes } from 'node:crypto';
import { hashOf } from './canonical.js';
import { signHex } from './keys.js';
import { CHECKS, totalValue, positionValue } from './checks.js';
import { tradeHashOf } from './approvals.js';

const ZERO = '0'.repeat(64);

function proposalErrors(p) {
  const errs = [];
  if (!p || typeof p !== 'object') return ['proposal is not an object'];
  if (!p.id) errs.push('missing id');
  if (p.side !== 'buy' && p.side !== 'sell') errs.push('side must be buy or sell');
  if (!p.token || typeof p.token !== 'string') errs.push('missing token address');
  if (typeof p.amountUsd !== 'number' || !Number.isFinite(p.amountUsd) || p.amountUsd <= 0) errs.push('amountUsd must be a positive number');
  return errs;
}

/**
 * Pure evaluation. No side effects, no model call.
 * Block always beats escalate, escalate beats approve. Any check that errors blocks.
 */
export function evaluate({ mandate, proposal, state, halted = false, approvalGranted = false, checks = CHECKS }) {
  const bad = proposalErrors(proposal);
  if (bad.length) {
    return {
      verdict: 'block',
      reasons: [{ check: 'proposal', code: 'INVALID_PROPOSAL', message: 'The proposal is malformed: ' + bad.join(', ') + '.', retry: 'never' }],
      checks: [],
      coverage: { ran: [], notRun: checks.map((c) => ({ id: c.id, why: 'invalid proposal' })), notApplicable: [] },
      inputs: null,
    };
  }
  const addr = proposal.token.toLowerCase();
  const ctx = {
    mandate, proposal, state, now: state.now, addr, halted,
    token: state.tokens?.[addr],
    allowed: mandate.allowlist.some((a) => a.address === addr),
    amount: proposal.amountUsd,
  };
  const results = [];
  for (const c of checks) {
    try {
      let r = c.run(ctx);
      if (approvalGranted && r.status === 'escalate') r = { id: r.id, status: 'pass', data: { approvedByOwner: true, code: r.code } };
      results.push(r);
    } catch (e) {
      results.push({ id: c.id, status: 'error', code: 'ENGINE_ERROR', message: `The "${c.id}" check failed to run (${e.message}). Failing closed.`, retry: 'later' });
    }
  }
  const blocking = results.filter((r) => r.status === 'block' || r.status === 'error');
  const escalating = results.filter((r) => r.status === 'escalate');
  const verdict = blocking.length ? 'block' : escalating.length ? 'escalate' : 'approve';
  const reasonSrc = blocking.length ? blocking : escalating;
  const reasons = reasonSrc.map((r) => ({
    check: r.id, code: r.code, message: r.message, retry: r.retry, retryAfterMs: r.retryAfterMs, suggestion: r.suggestion, data: r.data,
  }));
  const coverage = {
    ran: results.filter((r) => ['pass', 'block', 'escalate'].includes(r.status)).map((r) => r.id),
    notRun: results.filter((r) => ['skipped', 'error'].includes(r.status)).map((r) => ({ id: r.id, why: r.why ?? r.message })),
    notApplicable: results.filter((r) => r.status === 'na').map((r) => ({ id: r.id, why: r.why })),
  };
  const t = ctx.token;
  const inputs = {
    marketOpen: !!state.marketOpen,
    token: t ? { symbol: t.symbol, multiplier: t.multiplier, refPrice: t.refPrice, refUpdatedAt: t.refUpdatedAt, dexPrice: t.dexPrice, poolDepthUsd: t.poolDepthUsd } : null,
    portfolioTotalUsd: Math.round(totalValue(state) * 100) / 100,
    positionValueUsd: Math.round(positionValue(state, addr) * 100) / 100,
    cashUsd: state.portfolio?.cashUsd,
  };
  return {
    verdict, reasons, coverage, inputs,
    checks: results.map((r) => ({ id: r.id, status: r.status, code: r.code })),
  };
}

/**
 * Decide one proposal and return a signed receipt that extends this owner's chain.
 * `head` is the last receipt of the chain ({ seq, hash }) or null for the first one.
 */
export function decide({ mandate, proposal, state, head, signer, symbol }) {
  const decision = evaluate({ mandate, proposal, state });
  let tradeHash = null;
  let expiresAt = null;
  if (decision.verdict === 'escalate') {
    expiresAt = state.now + mandate.approvalTtlSec * 1000;
    tradeHash = tradeHashOf(proposal, mandate.version, expiresAt, randomBytes(8).toString('hex'));
  }
  const rec = {
    seq: head ? head.seq + 1 : 0,
    ts: state.now,
    kind: 'decision',
    mandateVersion: mandate.version,
    mandateHash: mandate.hash,
    prevHash: head ? head.hash : ZERO,
    proposalId: proposal.id,
    tradeHash,
    verdict: decision.verdict,
    reasons: decision.reasons.map(({ check, code, message }) => ({ check, code, message })),
    checks: decision.checks,
    coverage: decision.coverage,
    inputs: decision.inputs,
    trade: { side: proposal.side, token: proposal.token, symbol: symbol ?? null, amountUsd: proposal.amountUsd },
  };
  const hash = hashOf(rec);
  const receipt = { ...rec, hash, sig: signHex(signer.privateKey, hash) };
  return { decision, receipt, tradeHash, expiresAt };
}
