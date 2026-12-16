import { redis, storeConfigured } from './_lib/store.js';
import { signerFromEnv } from './_lib/agent/keys.js';

const ADDR = /^0x[0-9a-fA-F]{40}$/;

// What the agent is doing for one wallet: balances, the open trade offer, and the latest signed decisions.
export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  const address = String(req.query?.address ?? '').toLowerCase();
  if (!ADDR.test(address)) return res.status(400).json({ error: 'bad address' });
  try {
    const rawAgent = await redis(['GET', `mx:agent:${address}`]);
    const rawReceipts = await redis(['LRANGE', `mx:rcpt:${address}`, '-200', '-1']);
    const all = (rawReceipts ?? []).map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean);
    const receipts = all.filter((r, i) => i >= all.length - 30 || r.kind === 'execution');
    const rawHalt = await redis(['GET', `mx:halt:${address}`]);
    let signer = null;
    try { signer = signerFromEnv().publicHex; } catch { /* not set yet */ }
    return res.status(200).json({ agent: rawAgent ? JSON.parse(rawAgent) : null, receipts, signer, halt: rawHalt ? JSON.parse(rawHalt) : null });
  } catch (e) {
    return res.status(502).json({ error: 'storage error', message: String(e.message || e) });
  }
}
