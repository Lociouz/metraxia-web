import { redis, storeConfigured } from './_lib/store.js';
import { isOwner } from './_lib/auth.js';

const STATE = 'mx:state';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type, x-ingest-key');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  try {
    if (req.method === 'POST') {
      if (!isOwner(req)) return res.status(401).json({ error: 'unauthorized' });
      const body = req.body;
      if (!body || typeof body !== 'object') return res.status(400).json({ error: 'bad request' });
      await redis(['SET', STATE, JSON.stringify({ ...body, receivedAt: Date.now() })]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'GET') {
      const raw = await redis(['GET', STATE]);
      res.setHeader('cache-control', 's-maxage=5, stale-while-revalidate=10');
      return res.status(200).json(raw ? JSON.parse(raw) : { empty: true });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'storage error', message: String(e.message || e) });
  }
}
