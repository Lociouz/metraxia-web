import { redis, storeConfigured } from './_lib/store.js';
import { hashOf } from './_lib/agent/canonical.js';
import { signHex, signerFromEnv } from './_lib/agent/keys.js';

export const config = { maxDuration: 30 };

// After the user's swap lands, this checks it on Base and adds a signed receipt to their chain.
// It only records a swap that really happened: the transaction succeeded and the tokens reached the wallet.
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const TX = /^0x[0-9a-fA-F]{64}$/;
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ZERO = '0'.repeat(64);
const rpcUrl = () => process.env.BASE_RPC_URL || 'https://mainnet.base.org';
const pad = (a) => '0x' + String(a).toLowerCase().replace(/^0x/, '').padStart(64, '0');
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';

const fail = (res, code, error, extra = {}) => res.status(code).json({ ok: false, error, ...extra });

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  const { address, offerId, txHash } = req.body ?? {};
  if (!ADDR.test(String(address)) || !TX.test(String(txHash))) return fail(res, 400, 'bad request');
  const owner = String(address).toLowerCase();
  const lockKey = `mx:lock:${owner}`;
  try {
    const locked = await redis(['SET', lockKey, '1', 'NX', 'EX', '25']);
    if (locked !== 'OK') return fail(res, 503, 'busy, try again', { retry: true });
    try {
      const raw = await redis(['GET', `mx:agent:${owner}`]);
      const agent = raw ? JSON.parse(raw) : null;
      if (agent?.lastSwap?.txHash === txHash) return res.status(200).json({ ok: true, txHash, already: true });
      const offer = agent?.offer;
      if (!offer || offer.id !== offerId) return fail(res, 409, 'No open offer matches this swap.');

      const rr = await fetch(rpcUrl(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getTransactionReceipt', params: [txHash] }),
        signal: AbortSignal.timeout(10000),
      });
      const rcpt = (await rr.json())?.result;
      if (!rcpt) return fail(res, 202, 'The transaction is not confirmed yet.', { retry: true });
      if (rcpt.status !== '0x1') return fail(res, 409, 'That transaction failed on Base.');
      const out = offer.side === 'buy' ? String(offer.token).toLowerCase() : USDC;
      const arrived = (rcpt.logs ?? []).some((l) => String(l.address).toLowerCase() === out && l.topics?.[0] === TRANSFER && String(l.topics?.[2]).toLowerCase() === pad(owner));
      if (!arrived) return fail(res, 409, 'That transaction did not deliver the tokens to this wallet.');

      const signer = signerFromEnv();
      const head = JSON.parse((await redis(['GET', `mx:head:${owner}`])) || 'null');
      const now = Date.now();
      const rec = {
        seq: head ? head.seq + 1 : 0,
        ts: now,
        kind: 'execution',
        mandateHash: agent.mandateHash ?? null,
        prevHash: head ? head.hash : ZERO,
        proposalId: offer.id,
        verdict: 'approve',
        trade: { side: offer.side, token: offer.token, symbol: offer.symbol ?? null, amountUsd: offer.amountUsd },
        txHash,
        chain: 'base',
        blockNumber: rcpt.blockNumber ?? null,
      };
      const hash = hashOf(rec);
      const receipt = { ...rec, hash, sig: signHex(signer.privateKey, hash) };
      await redis(['RPUSH', `mx:rcpt:${owner}`, JSON.stringify(receipt)]);
      await redis(['LTRIM', `mx:rcpt:${owner}`, '-200', '-1']);
      await redis(['SET', `mx:head:${owner}`, JSON.stringify({ seq: receipt.seq, hash: receipt.hash })]);
      const next = { ...agent, offer: null, nextProposalAt: now + 30 * 60 * 1000, lastSwap: { txHash, at: now, side: offer.side, symbol: offer.symbol ?? null, amountUsd: offer.amountUsd }, note: 'Your swap is done. The agent checks again soon.' };
      await redis(['SET', `mx:agent:${owner}`, JSON.stringify(next)]);
      return res.status(200).json({ ok: true, txHash });
    } finally {
      await redis(['DEL', lockKey]).catch(() => {});
    }
  } catch (e) {
    return fail(res, 502, 'Could not record the swap: ' + String(e.message || e));
  }
}
