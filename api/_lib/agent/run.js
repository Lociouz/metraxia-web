import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { redis } from '../store.js';
import { loadStocks } from '../market.js';
import { compileMandate } from '../../../src/app/compile.js';
import { createMandate } from './mandate.js';
import { isUsMarketOpen, regimeAt } from './calendar.js';
import { juryFor } from '../jury.js';
import { sampleMarket } from '../evidence.js';
import { buildLiveState, createMultiplierTracker } from './liveState.js';
import { proposeRebalance } from './rebalancer.js';
import { totalValue, positionValue } from './checks.js';
import { decide, evaluate } from './engine.js';
import { readBalances } from './chain.js';
import { signerFromEnv } from './keys.js';
import { explainDecision } from '../bankr.js';
import { proposeSellRule } from './sellrules.js';
import { sendAlert } from '../notify.js';
import { secondPrice } from '../second.js';
import { keldrinCheck } from '../keldrin.js';

/**
 * The Metraxia agent, running on the server. One pass looks at every wallet that has a signed
 * mandate, reads that wallet's real balances on Base, proposes at most one small trade, runs the
 * 14 checks, and saves a signed decision. It never holds anyone's money or keys: the user taps
 * Approve and the swap goes from their own wallet.
 */

const OFFER_TTL_MS = 15 * 60 * 1000;
const NEXT_PROPOSAL_MS = 30 * 60 * 1000;
const RECEIPTS_KEPT = 200;
const REPEAT_OFFER_MS = 24 * 60 * 60 * 1000;
const REPEAT_BLOCK_MS = 2 * 60 * 60 * 1000;

const mandateKey = (a) => `mx:mandate:${a}`;
const agentKey = (a) => `mx:agent:${a}`;
const headKey = (a) => `mx:head:${a}`;
const rcptKey = (a) => `mx:rcpt:${a}`;

async function getJ(key) {
  const raw = await redis(['GET', key]);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
const setJ = (key, value) => redis(['SET', key, JSON.stringify(value)]);

async function listOwners() {
  const out = [];
  let cursor = '0';
  for (let i = 0; i < 50; i++) {
    const r = await redis(['SCAN', cursor, 'MATCH', 'mx:mandate:*', 'COUNT', '200']);
    cursor = String(r[0]);
    for (const k of r[1]) out.push(String(k).slice('mx:mandate:'.length));
    if (cursor === '0') break;
  }
  return [...new Set(out)];
}

/** Checks that the mandate text was signed by the wallet it names (works for passkey smart wallets too). */
async function verifyMandate(rec) {
  const { address, text, message, signature } = rec;
  if (typeof message !== 'string' || typeof text !== 'string' || typeof signature !== 'string') return false;
  if (!message.includes(text)) return false;
  try {
    const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL || undefined) });
    return Boolean(await client.verifyMessage({ address, message, signature }));
  } catch {
    return false;
  }
}

/** Turns the saved plain-English text into a hashed mandate, using the same compiler as the app. */
function buildMandate(rec, registry) {
  const c = compileMandate(rec.text, { registry });
  if (!c || !c.mandateInput) throw new Error('The mandate text could not be read.');
  if (!c.ok) {
    const r = c.rejected[0];
    throw new Error(`A rule could not be read safely: "${r?.text ?? ''}". ${r?.reason ?? ''}`.trim());
  }
  const mi = c.mandateInput;
  if (mi.maxPositionPct === undefined || mi.approvalAboveUsd === undefined) {
    throw new Error('A mandate must say how much one stock can be and when to ask the owner.');
  }
  // The app only lets a wallet sign a mandate after the eligibility step, so signing counts as attesting.
  return createMandate({ ...mi, owner: String(rec.address).toLowerCase(), jurisdictionAttested: true }, Math.floor((rec.receivedAt ?? 0) / 1000) || 1);
}

// The smallest trade scales with the wallet inside the rebalancer, so only the largest single trade is set here.
const cfgFor = () => ({
  maxTradeUsd: 100,
  minTradeUsd: 10,
  cashTargetPct: 40,
  bandPct: 2,
});

function nextProposal({ state, mandate, now, cfg, muted }) {
  let view = state;
  for (let i = 0; i < 12; i++) {
    const p = proposeRebalance({ state: view, mandate, now, cfg });
    if (!p) return null;
    const token = p.token.toLowerCase();
    if (p.side !== 'buy' || !muted[token]) return p;
    const price = view.tokens?.[token]?.refPrice;
    if (!price) return null;
    const held = view.portfolio.positions[token]?.rawBalance ?? 0;
    view = {
      ...view,
      portfolio: {
        cashUsd: Math.max(0, view.portfolio.cashUsd - p.amountUsd),
        positions: { ...view.portfolio.positions, [token]: { rawBalance: held + p.amountUsd / price } },
      },
    };
  }
  return null;
}

async function withSecond(state, tokenAddr, ticker, now) {
  const t = state.tokens?.[tokenAddr];
  if (!t) return state;
  const [second, keldrin] = await Promise.all([secondPrice(ticker, now), keldrinCheck(tokenAddr, { now })]);
  return { ...state, tokens: { ...state.tokens, [tokenAddr]: { ...t, second, keldrin, jury: juryFor({ regime: regimeAt(now), now, token: t, second }) } } };
}

async function runOne(addr, ctx) {
  const lockKey = `mx:lock:${addr}`;
  const locked = await redis(['SET', lockKey, '1', 'NX', 'EX', '55']);
  if (locked !== 'OK') return { address: addr, status: 'busy' };
  try {
    const { now, stocks, stockByAddr, tokens, registry, changedAt, marketOpen, signer, decimals, throttleMs } = ctx;
    const prev = (await getJ(agentKey(addr))) || {};
    if (throttleMs && prev.at && now - prev.at < throttleMs) return { address: addr, status: 'recent' };

    const rec = await getJ(mandateKey(addr));
    if (!rec) return { address: addr, status: 'no_mandate' };
    // Rules signed inside a partner's app are for checking only. The owner did not ask for an agent.
    if (rec.checkOnly) return { address: addr, status: 'check_only' };
    const save = async (patch) => {
      const next = { ...prev, address: addr, at: now, marketOpen, ...patch };
      await setJ(agentKey(addr), next);
      return next;
    };

    if (!(rec.verified === true && rec.verifiedSig === rec.signature)) {
      rec.verified = await verifyMandate(rec);
      rec.verifiedSig = rec.signature;
      await setJ(mandateKey(addr), rec);
    }
    if (!rec.verified) {
      await save({ state: 'unverified', note: 'The mandate signature does not match this wallet. Sign the mandate again.', offer: null });
      return { address: addr, status: 'unverified' };
    }

    let mandate;
    try { mandate = buildMandate(rec, registry); }
    catch (e) {
      await save({ state: 'mandate_error', note: String(e.message || e), offer: null });
      return { address: addr, status: 'mandate_error', message: String(e.message || e) };
    }

    let balances;
    try { balances = await readBalances(addr, mandate.allowlist.map((a) => a.address), decimals); }
    catch (e) {
      await save({ state: 'balance_error', note: 'Could not read this wallet on Base right now. Trying again soon.' });
      return { address: addr, status: 'balance_error' };
    }

    const allowAddrs = new Set(mandate.allowlist.map((a) => a.address));
    const build = (extra = {}) => buildLiveState({ now, tokens, allowAddrs, balances, changedAt, marketOpen, ...extra });
    const state0 = build();
    const total = totalValue(state0);
    const rows = mandate.allowlist.map((a) => {
      const units = balances.tokens[a.address] ?? 0;
      const valueUsd = positionValue(state0, a.address);
      return { ticker: a.symbol, address: a.address, units, valueUsd: Math.round(valueUsd * 100) / 100, share: total > 0 ? Math.round((valueUsd / total) * 1000) / 10 : 0 };
    });
    const snapshot = { cashUsd: Math.round(balances.cashUsd * 100) / 100, totalUsd: Math.round(total * 100) / 100, rows };

    let offer = prev.offer && prev.offer.expiresAt > now ? prev.offer : null;
    let nextProposalAt = prev.nextProposalAt ?? 0;
    let note = total > 0 ? 'No trade needed.' : 'No funds on Base yet. Add USDC to this wallet and your agent starts.';
    let verdict = null;

    // The owner's kill switch: while halted the agent proposes nothing and any open offer is dropped.
    const haltRec = await getJ(`mx:halt:${addr}`);
    const halted = Boolean(haltRec && haltRec.halted);
    if (halted) { offer = null; note = 'Trading is halted. Only you can resume it.'; }

    // The owner's price rules come first: they can fire any time, a rebalance only on its own schedule.
    let sell = { proposal: null, sellState: prev.sellState ?? {} };
    if (!offer && total > 0 && !halted) sell = proposeSellRule({ state: state0, mandate, rows, sellState: prev.sellState ?? {}, now });
    let newOffer = false;

    const muted = {};
    if (prev.mandateHash === mandate.hash) {
      for (const [token, m] of Object.entries(prev.muted ?? {})) {
        if (m.until > now && (balances.tokens[token] ?? 0) <= m.units) muted[token] = m;
      }
      if (prev.offer && prev.offer.side === 'buy' && !muted[prev.offer.token] && prev.offer.createdAt + REPEAT_OFFER_MS > now && (balances.tokens[prev.offer.token] ?? 0) <= 0) {
        muted[prev.offer.token] = { until: prev.offer.createdAt + REPEAT_OFFER_MS, units: 0 };
      }
    }

    if (!offer && total > 0 && !halted && (sell.proposal || now >= nextProposalAt)) {
      const proposal = sell.proposal ?? nextProposal({ state: state0, mandate, now, cfg: cfgFor(total), muted });
      if (!proposal && Object.keys(muted).length) note = 'Nothing new to suggest. An earlier suggestion is not repeated today.';
      if (proposal) {
        const tokenAddr = proposal.token.toLowerCase();
        const st = stockByAddr[tokenAddr];
        const state1 = await withSecond(build({ focusAddr: tokenAddr, market: { dexPrice: st?.dexPrice, poolDepthUsd: st?.liquidityUsd } }), tokenAddr, st?.ticker, now);
        const symbol = mandate.allowlist.find((a) => a.address === tokenAddr)?.symbol ?? null;
        const head = await getJ(headKey(addr));
        const { decision, receipt, tradeHash, expiresAt } = decide({ mandate, proposal, state: state1, head, signer, symbol });
        await redis(['RPUSH', rcptKey(addr), JSON.stringify(receipt)]);
        await redis(['LTRIM', rcptKey(addr), String(-RECEIPTS_KEPT), '-1']);
        await setJ(headKey(addr), { seq: receipt.seq, hash: receipt.hash });
        verdict = decision.verdict;
        nextProposalAt = now + NEXT_PROPOSAL_MS;
        if (proposal.side === 'buy') muted[tokenAddr] = { until: now + (decision.verdict === 'block' ? REPEAT_BLOCK_MS : REPEAT_OFFER_MS), units: balances.tokens[tokenAddr] ?? 0 };
        // Bankr's LLM Gateway writes the plain-English reason. It never changes the decision, and if Bankr is off or fails, the normal reason is shown.
        const why = await explainDecision({ side: proposal.side, symbol, amountUsd: proposal.amountUsd, verdict: decision.verdict, rationale: proposal.rationale, reasons: decision.reasons });
        if (decision.verdict === 'block') {
          note = why ? why.text : `Blocked: ${decision.reasons[0]?.message ?? 'a safety check stopped this trade.'}`;
        } else {
          offer = {
            id: proposal.id,
            side: proposal.side,
            token: tokenAddr,
            symbol,
            amountUsd: proposal.amountUsd,
            verdict: decision.verdict,
            needsApproval: decision.verdict === 'escalate',
            tradeHash,
            rationale: proposal.rationale,
            explain: why ? why.text : null,
            explainedBy: why ? 'bankr' : null,
            receiptSeq: receipt.seq,
            createdAt: now,
            expiresAt: Math.min(now + OFFER_TTL_MS, expiresAt ?? Infinity),
          };
          note = why ? why.text : proposal.rationale;
          newOffer = true;
        }
      }
    } else if (offer) {
      note = offer.explain || offer.rationale;
    }

    await save({ state: 'ok', mandateHash: mandate.hash, ...snapshot, offer, nextProposalAt, note, halted, muted, sellState: sell.sellState, signer: signer.publicHex });
    if (newOffer && offer) await sendAlert(addr, offer);
    return { address: addr, status: 'ok', verdict, offer: Boolean(offer) };
  } finally {
    await redis(['DEL', lockKey]).catch(() => {});
  }
}

export async function runAgent({ only = null, throttleMs = 0 } = {}) {
  const now = Date.now();
  const signer = signerFromEnv();
  const data = await loadStocks(globalThis.fetch, now);
  const stocks = data.stocks ?? [];
  if (!stocks.length) throw new Error('No stock data right now.');
  const tokens = stocks.filter((s) => s.address).map((s) => ({
    address: s.address, symbol: s.symbol ?? s.ticker, multiplier: s.multiplier, refPrice: s.refPrice, refUpdatedAt: s.refUpdatedAt, paused: s.paused,
  }));
  const stockByAddr = Object.fromEntries(stocks.filter((s) => s.address).map((s) => [s.address, s]));
  const registry = Object.fromEntries(stocks.map((s) => [s.ticker, s.address ?? s.ticker]));

  const tracker = createMultiplierTracker((await getJ('mx:mult')) || {});
  for (const t of tokens) tracker.observe(t.address, t.multiplier, now);
  const snap = tracker.snapshot();
  await setJ('mx:mult', snap);

  const ctx = { now, stocks, stockByAddr, tokens, registry, changedAt: snap.changedAt, marketOpen: isUsMarketOpen(now), signer, decimals: {}, throttleMs };
  if (!only) await sampleMarket({ stocks, regime: regimeAt(now), now });
  const owners = only ? [String(only).toLowerCase()] : await listOwners();
  const results = [];
  for (const addr of owners) {
    try { results.push(await runOne(addr, ctx)); }
    catch (e) { results.push({ address: addr, status: 'error', message: String(e.message || e) }); }
  }
  await setJ('mx:run:last', { at: now, wallets: results.length });
  return { ok: true, at: now, marketOpen: ctx.marketOpen, wallets: results.length, results };
}

/** Loads one wallet's signed mandate, balances and live data, ready for one trade to be evaluated. Saves nothing. */
export async function prepareTrade({ address, ticker }) {
  const addr = String(address).toLowerCase();
  const rec = await getJ(mandateKey(addr));
  if (!rec) throw new Error('Sign your mandate first.');
  if (!(rec.verified === true && rec.verifiedSig === rec.signature) && !(await verifyMandate(rec))) throw new Error('The mandate signature does not match this wallet. Sign it again.');
  const now = Date.now();
  const data = await loadStocks(globalThis.fetch, now);
  const stocks = data.stocks ?? [];
  const stock = stocks.find((s) => s.ticker === String(ticker).toUpperCase());
  if (!stock || !stock.address) throw new Error('No live data for that stock right now.');
  const tokens = stocks.filter((s) => s.address).map((s) => ({
    address: s.address, symbol: s.symbol ?? s.ticker, multiplier: s.multiplier, refPrice: s.refPrice, refUpdatedAt: s.refUpdatedAt, paused: s.paused,
  }));
  const registry = Object.fromEntries(stocks.map((s) => [s.ticker, s.address ?? s.ticker]));
  const mandate = buildMandate(rec, registry);
  const balances = await readBalances(addr, mandate.allowlist.map((a) => a.address), {});
  const tracker = createMultiplierTracker((await getJ('mx:mult')) || {});
  const state0 = buildLiveState({
    now, tokens, balances, marketOpen: isUsMarketOpen(now), changedAt: tracker.snapshot().changedAt,
    allowAddrs: new Set([...mandate.allowlist.map((a) => a.address), stock.address]),
    focusAddr: stock.address, market: { dexPrice: stock.dexPrice, poolDepthUsd: stock.liquidityUsd },
  });
  const state = await withSecond(state0, stock.address, stock.ticker, now);
  const haltRec = await getJ(`mx:halt:${addr}`);
  return { now, stock, mandate, state, halted: Boolean(haltRec && haltRec.halted) };
}

export async function observeTrade({ address, side, ticker, amountUsd }) {
  const { mandate, stock, state, halted } = await prepareTrade({ address, ticker });
  const d = evaluate({ mandate, proposal: { id: 'observe', side, token: stock.address, amountUsd }, state, halted });
  return { verdict: d.verdict, reasons: d.reasons.map((r) => r.message), coverage: d.coverage };
}
