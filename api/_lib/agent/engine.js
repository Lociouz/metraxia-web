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

const SECOND_ASK_BPS = 200;
const SECOND_BLOCK_BPS = 500;
const SECOND_MAX_AGE_MS = 15 * 60 * 1000;

export function secondSourceGuard({ token, state, now }) {
  const s = token?.second;
  if (!s || s.status === 'off') return { id: 'second_source', status: 'na', why: 'no second price source is set up' };
  if (!state.marketOpen) return { id: 'second_source', status: 'na', why: 'the market is closed' };
  if (s.status !== 'ok' || !(token.refPrice > 0) || !(token.multiplier > 0)) return { id: 'second_source', status: 'skipped', why: 'the second price source did not answer' };
  if (now - s.at > SECOND_MAX_AGE_MS) return { id: 'second_source', status: 'skipped', why: 'the second price is too old' };
  const ref = token.refPrice / token.multiplier;
  const bps = Math.round((Math.abs(s.price - ref) / ref) * 10000);
  const words = `Two price sources disagree by ${(bps / 100).toFixed(1)}%. Base says $${ref.toFixed(2)} per share and the second source says $${s.price.toFixed(2)}.`;
  if (bps > SECOND_BLOCK_BPS) return { id: 'second_source', status: 'block', code: 'SECOND_SOURCE_DISAGREES', message: words, retry: 'later' };
  if (bps > SECOND_ASK_BPS) return { id: 'second_source', status: 'escalate', code: 'SECOND_SOURCE_DISAGREES', message: words, retry: 'later' };
  return { id: 'second_source', status: 'pass', data: { bps } };
}

const KELDRIN_ASK = {
  identity_stale: "Keldrin could not confirm this token's identity today.",
  identity_not_checked: "Keldrin could not confirm this token's identity today.",
  corporate_action_within_window: 'A corporate action, such as a dividend, is expected within 7 days, so the value per token may change.',
  corporate_action_announced_undated: 'The issuer announced a corporate action with no date. It may apply at any time.',
  corporate_action_overdue: 'A declared corporate action is overdue, so prices from the current multiplier may be out of date.',
  corporate_actions_unknown: 'Keldrin could not establish whether a corporate action is coming.',
  multiplier_not_current: 'The multiplier on record looks out of date.',
  nav_unexpectedly_stale: 'The reference price looks out of date.',
  nav_stale_extended_hours: 'The reference price has been quiet longer than usual.',
  gap_over_threshold: 'The onchain price and the reference price differ by more than 2%.',
  thin_market: 'Liquidity is below the minimum Keldrin considers safe to read.',
};
const KELDRIN_BLOCK = {
  identity_mismatch: "Keldrin says this token's onchain identity does not match Coinbase's registry.",
  registered_not_issued: 'Keldrin says no tokens of this stock have been issued.',
};

export function keldrinGuard({ token, proposal }) {
  const k = token?.keldrin;
  if (!k) return { id: 'keldrin', status: 'na', why: 'no independent Keldrin check was requested' };
  if (proposal.side !== 'buy') return { id: 'keldrin', status: 'na', why: 'selling is never held back by this check' };
  if (k.status !== 'ok') return { id: 'keldrin', status: 'escalate', unchecked: true, code: 'KELDRIN_UNCHECKED', why: 'Keldrin did not answer', message: 'Keldrin could not check this token right now, so it is your decision.', retry: 'later' };
  const rows = k.checks ?? [];
  const failed = rows.filter((c) => c[1] === 'fail');
  if (failed.length) return { id: 'keldrin', status: 'block', code: 'KELDRIN_BLOCK', message: failed.map((c) => KELDRIN_BLOCK[c[2]] ?? `Keldrin reports a failed check: ${c[0]}.`).join(' '), retry: 'later' };
  const asks = rows.filter((c) => KELDRIN_ASK[c[2]]);
  if (asks.length) return { id: 'keldrin', status: 'escalate', code: 'KELDRIN_REVIEW', message: [...new Set(asks.map((c) => KELDRIN_ASK[c[2]]))].join(' '), retry: 'later' };
  const unknown = rows.filter((c) => c[1] === 'unknown').map((c) => c[0]);
  if (unknown.length) return { id: 'keldrin', status: 'escalate', unchecked: true, code: 'KELDRIN_UNCHECKED', why: 'Keldrin could not establish: ' + unknown.join(', '), message: 'Keldrin could not establish part of this check, so it is your decision.', retry: 'later' };
  return { id: 'keldrin', status: 'pass', data: { overall: k.overall } };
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
  const all = [...results, secondSourceGuard(ctx), keldrinGuard(ctx)];
  const blocking = all.filter((r) => r.status === 'block' || r.status === 'error');
  const escalating = all.filter((r) => r.status === 'escalate');
  const verdict = blocking.length ? 'block' : escalating.length ? 'escalate' : 'approve';
  const reasonSrc = blocking.length ? blocking : escalating;
  const reasons = reasonSrc.map((r) => ({
    check: r.id, code: r.code, message: r.message, retry: r.retry, retryAfterMs: r.retryAfterMs, suggestion: r.suggestion, data: r.data,
  }));
  const coverage = {
    ran: all.filter((r) => ['pass', 'block', 'escalate'].includes(r.status) && !r.unchecked).map((r) => r.id),
    notRun: all.filter((r) => ['skipped', 'error'].includes(r.status) || r.unchecked).map((r) => ({ id: r.id, why: r.why ?? r.message })),
    notApplicable: all.filter((r) => r.status === 'na').map((r) => ({ id: r.id, why: r.why })),
  };
  const t = ctx.token;
  const inputs = {
    marketOpen: !!state.marketOpen,
    token: t ? { symbol: t.symbol, multiplier: t.multiplier, refPrice: t.refPrice, refUpdatedAt: t.refUpdatedAt, dexPrice: t.dexPrice, poolDepthUsd: t.poolDepthUsd, secondPrice: t.second?.status === 'ok' ? t.second.price : null, jury: t.jury ?? null, keldrin: t.keldrin ?? null } : null,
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
