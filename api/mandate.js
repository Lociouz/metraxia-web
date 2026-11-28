import { redis, storeConfigured } from './_lib/store.js';

// A mailbox for the owner's signed mandate. Anyone can post, but the engine only adopts a mandate
// whose signature it can verify against the owner address it was set up with.
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const key = (a) => `mx:mandate:${a.toLowerCase()}`;

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  try {
    if (req.method === 'POST') {
      const b = req.body;
      if (!b || typeof b !== 'object') return res.status(400).json({ error: 'bad request' });
      const { address, text, message, signature } = b;
      if (!ADDR.test(String(address))) return res.status(400).json({ error: 'bad address' });
      if (typeof text !== 'string' || !text.trim() || text.length > 2000) return res.status(400).json({ error: 'bad text' });
      if (typeof message !== 'string' || message.length > 4000 || !message.includes(text)) return res.status(400).json({ error: 'bad message' });
      if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature) || signature.length > 4000) return res.status(400).json({ error: 'bad signature' });
      await redis(['SET', key(address), JSON.stringify({ address, text, message, signature, receivedAt: Date.now() })]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'GET') {
      const address = String(req.query?.address ?? '');
      if (!ADDR.test(address)) return res.status(400).json({ error: 'bad address' });
      const raw = await redis(['GET', key(address)]);
      res.setHeader('cache-control', 'no-store');
      return res.status(200).json(raw ? JSON.parse(raw) : { empty: true });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'storage error', message: String(e.message || e) });
  }
}
