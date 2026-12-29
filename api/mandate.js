import { redis, storeConfigured } from './_lib/store.js';
import { verifySigned } from './_lib/signed.js';

// The owner's signed mandate, saved from the Metraxia app. It is stored only if the wallet really signed it
// just now, so nobody else can replace a wallet's rules or bring back older ones.
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const WINDOW_MS = 10 * 60 * 1000;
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
      const at = typeof message === 'string' ? message.split('\nSigned: ').pop() : '';
      if (message !== `Metraxia mandate\n\n${text}\n\nOwner: ${address}\nSigned: ${at}`) return res.status(400).json({ error: 'bad message' });
      const signedAt = Date.parse(at);
      if (!Number.isFinite(signedAt) || Math.abs(Date.now() - signedAt) > WINDOW_MS) return res.status(400).json({ error: 'This signature is too old. Sign again.' });
      if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature) || signature.length > 4000) return res.status(400).json({ error: 'bad signature' });
      if (!(await verifySigned({ address, message, signature }))) return res.status(401).json({ error: 'The signature does not match this wallet.' });
      const raw = await redis(['GET', key(address)]);
      const old = raw ? JSON.parse(raw) : null;
      const oldAt = old ? old.signedAt ?? Date.parse(String(old.message).split('\nSigned: ').pop()) : NaN;
      if (signedAt <= oldAt) return res.status(400).json({ error: 'A newer mandate is already saved.' });
      await redis(['SET', key(address), JSON.stringify({ address, text, message, signature, receivedAt: Date.now(), signedAt })]);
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
