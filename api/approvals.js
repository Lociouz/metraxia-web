import { redis, storeConfigured } from './_lib/store.js';

// A mailbox for the owner's signed approvals. Anyone can post, but the engine side only acts on an
// approval whose signature verifies against the owner address and that matches a trade still waiting.
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const HASH = /^[0-9a-fA-F]{16,128}$/;
const key = (a) => `mx:approvals:${a.toLowerCase()}`;
const KEEP = 50;

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  try {
    if (req.method === 'POST') {
      const b = req.body;
      if (!b || typeof b !== 'object') return res.status(400).json({ error: 'bad request' });
      const { address, tradeHash, message, signature } = b;
      if (!ADDR.test(String(address))) return res.status(400).json({ error: 'bad address' });
      if (!HASH.test(String(tradeHash))) return res.status(400).json({ error: 'bad trade hash' });
      if (typeof message !== 'string' || message.length > 400 || !message.includes(tradeHash)) return res.status(400).json({ error: 'bad message' });
      if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature) || signature.length > 4000) return res.status(400).json({ error: 'bad signature' });
      const raw = await redis(['GET', key(address)]);
      const list = (raw ? JSON.parse(raw) : []).filter((x) => x.tradeHash !== tradeHash);
      list.push({ address, tradeHash, message, signature, receivedAt: Date.now() });
      await redis(['SET', key(address), JSON.stringify(list.slice(-KEEP))]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'GET') {
      const address = String(req.query?.address ?? '');
      if (!ADDR.test(address)) return res.status(400).json({ error: 'bad address' });
      const raw = await redis(['GET', key(address)]);
      res.setHeader('cache-control', 'no-store');
      return res.status(200).json({ approvals: raw ? JSON.parse(raw) : [] });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'storage error', message: String(e.message || e) });
  }
}
