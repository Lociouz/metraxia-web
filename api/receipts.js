import { redis, storeConfigured } from './_lib/store.js';
import { isOwner } from './_lib/auth.js';

const RUNS = 'mx:runs';
const key = (runId) => `mx:r:${runId}`;
const okRun = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type, x-ingest-key');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  try {
    if (req.method === 'POST') {
      if (!isOwner(req)) return res.status(401).json({ error: 'unauthorized' });
      const { runId, from, receipts } = req.body ?? {};
      if (!okRun(runId) || !Number.isInteger(from) || from < 0 || !Array.isArray(receipts)) return res.status(400).json({ error: 'bad request' });
      const have = Number(await redis(['LLEN', key(runId)]));
      if (from > have) return res.status(409).json({ error: 'gap', have });
      const fresh = receipts.slice(have - from);
      if (fresh.length) {
        await redis(['RPUSH', key(runId), ...fresh.map((r) => JSON.stringify(r))]);
        await redis(['ZADD', RUNS, Date.now(), runId]);
      }
      return res.status(200).json({ ok: true, count: have + fresh.length });
    }
    if (req.method === 'GET') {
      let runId = req.query?.runId;
      if (runId !== undefined && !okRun(runId)) return res.status(400).json({ error: 'bad runId' });
      if (!runId) runId = (await redis(['ZREVRANGE', RUNS, 0, 0]))?.[0];
      if (!runId) { res.setHeader('cache-control', 's-maxage=5'); return res.status(200).json({ runId: null, count: 0, receipts: [] }); }
      const limit = Math.min(Math.max(parseInt(req.query?.limit ?? '100', 10) || 100, 1), 500);
      const count = Number(await redis(['LLEN', key(runId)]));
      const rows = await redis(['LRANGE', key(runId), -limit, -1]);
      res.setHeader('cache-control', 's-maxage=5, stale-while-revalidate=10');
      return res.status(200).json({ runId, count, receipts: (rows ?? []).map((r) => JSON.parse(r)) });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'storage error', message: String(e.message || e) });
  }
}
