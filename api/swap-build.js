import { redis, storeConfigured } from './_lib/store.js';
import { loadStocks } from './_lib/market.js';
import { USDC } from './_lib/agent/chain.js';

export const config = { maxDuration: 30 };

// Builds the swap for the agent's open trade offer. It only ever builds what the offer says,
// for the wallet that owns the offer. The user's own wallet sends it, so Metraxia holds no funds.
const KYBER = 'https://aggregator-api.kyberswap.com/base/api/v1';
const ROUTER = '0x6131b5fae19ea4f9d964eac0408e4408b66337b5'; // KyberSwap router on Base
const SLIPPAGE_BPS = 100; // the swap fails instead of filling more than 1% worse than quoted
const MAX_SHORTFALL = 0.03; // refuse a quote that returns less than 97% of the value going in
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const rpcUrl = () => process.env.BASE_RPC_URL || 'https://mainnet.base.org';
const pad = (a) => String(a).toLowerCase().replace(/^0x/, '').padStart(64, '0');

async function ethCall(to, data) {
  const r = await fetch(rpcUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await r.json();
  if (!j.result) throw new Error('Base RPC could not read that');
  return j.result;
}

const fail = (res, code, error) => res.status(code).json({ ok: false, error });

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  try {
    const { address, offerId } = req.body ?? {};
    if (!ADDR.test(String(address))) return fail(res, 400, 'bad address');
    const owner = String(address).toLowerCase();
    const haltRaw = await redis(['GET', `mx:halt:${owner}`]);
    if (haltRaw && JSON.parse(haltRaw).halted) return fail(res, 409, 'Trading is halted. Resume trading first.');
    const raw = await redis(['GET', `mx:agent:${owner}`]);
    const offer = raw ? JSON.parse(raw).offer : null;
    if (!offer || offer.id !== offerId) return fail(res, 409, 'This trade offer is no longer available. Your agent will make a new one.');
    if (offer.expiresAt <= Date.now()) return fail(res, 409, 'This trade offer has expired. Your agent will make a new one.');

    const buy = offer.side === 'buy';
    const stock = String(offer.token).toLowerCase();
    const tokenIn = buy ? USDC : stock;
    const tokenOut = buy ? stock : USDC;

    let amountIn;
    if (buy) {
      amountIn = BigInt(Math.round(offer.amountUsd * 1e6));
    } else {
      const data = await loadStocks(globalThis.fetch, Date.now());
      const s = (data.stocks ?? []).find((x) => x.address === stock);
      const price = s ? (s.dexPrice ?? s.refPrice) : undefined;
      if (!(price > 0)) return fail(res, 502, 'No live price for this stock right now. Try again in a minute.');
      const dec = Number(BigInt(await ethCall(stock, '0x313ce567')));
      const units = offer.amountUsd / price;
      amountIn = dec >= 6 ? BigInt(Math.floor(units * 1e6)) * 10n ** BigInt(dec - 6) : BigInt(Math.floor(units * 10 ** dec));
    }
    if (amountIn <= 0n) return fail(res, 409, 'This trade is too small to swap.');

    const q = new URLSearchParams({ tokenIn, tokenOut, amountIn: amountIn.toString(), to: owner, slippageTolerance: String(SLIPPAGE_BPS), source: 'metraxia' });
    const r1 = await fetch(`${KYBER}/routes?${q}`, { headers: { 'x-client-id': 'metraxia' }, signal: AbortSignal.timeout(10000) });
    const j1 = await r1.json().catch(() => ({}));
    const rs = j1?.data?.routeSummary;
    if (!r1.ok || j1.code !== 0 || !rs) return fail(res, 502, 'No route was found for this trade right now. Try again in a minute.');
    if (String(j1.data.routerAddress).toLowerCase() !== ROUTER) return fail(res, 502, 'The quote came from an unexpected router, so it was refused.');
    const inUsd = Number(rs.amountInUsd);
    const outUsd = Number(rs.amountOutUsd);
    if (!(inUsd > 0) || !(outUsd > 0)) return fail(res, 502, 'The quote had no price, so it was refused.');
    if (outUsd < inUsd * (1 - MAX_SHORTFALL)) {
      return fail(res, 409, `Price impact is too high: about $${inUsd.toFixed(2)} in, $${outUsd.toFixed(2)} out. The swap was refused.`);
    }

    const r2 = await fetch(`${KYBER}/route/build`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-client-id': 'metraxia' },
      body: JSON.stringify({ routeSummary: rs, sender: owner, recipient: owner, slippageTolerance: SLIPPAGE_BPS, deadline: Math.floor(Date.now() / 1000) + 1200, source: 'metraxia' }),
      signal: AbortSignal.timeout(10000),
    });
    const j2 = await r2.json().catch(() => ({}));
    if (!r2.ok || j2.code !== 0 || !j2?.data?.data) return fail(res, 502, 'Could not build the swap right now. Try again in a minute.');
    if (String(j2.data.routerAddress).toLowerCase() !== ROUTER) return fail(res, 502, 'The swap came from an unexpected router, so it was refused.');

    const allowance = BigInt(await ethCall(tokenIn, '0xdd62ed3e' + pad(owner) + pad(ROUTER)));
    const calls = [];
    if (allowance < amountIn) calls.push({ to: tokenIn, value: '0x0', data: '0x095ea7b3' + pad(ROUTER) + amountIn.toString(16).padStart(64, '0') });
    calls.push({ to: j2.data.routerAddress, value: '0x' + BigInt(j2.data.transactionValue || '0').toString(16), data: j2.data.data });

    return res.status(200).json({
      ok: true,
      calls,
      needsApproval: calls.length > 1,
      summary: { side: offer.side, symbol: offer.symbol, amountInUsd: inUsd, amountOutUsd: outUsd, gasUsd: Number(rs.gasUsd) || null, slippageBps: SLIPPAGE_BPS },
      expiresAt: offer.expiresAt,
    });
  } catch (e) {
    return fail(res, 502, 'Could not prepare the swap: ' + String(e.message || e));
  }
}
