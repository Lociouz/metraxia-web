import { storeConfigured } from './_lib/store.js';
import { runAgent } from './_lib/agent/run.js';

export const config = { maxDuration: 60 };

const ADDR = /^0x[0-9a-fA-F]{40}$/;

// Runs the agent. With ?key=... (your INGEST_KEY) it runs for every wallet that has a signed mandate;
// the pinger calls it this way. With ?address=0x... and no key it runs for that one wallet, at most once a minute.
export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
  try {
    const key = req.headers['x-ingest-key'] || req.query?.key;
    const address = String(req.query?.address ?? '');
    if (address) {
      if (!ADDR.test(address)) return res.status(400).json({ error: 'bad address' });
      const keyed = process.env.INGEST_KEY && key === process.env.INGEST_KEY;
      return res.status(200).json(await runAgent({ only: address, throttleMs: keyed ? 0 : 60000 }));
    }
    if (!process.env.INGEST_KEY || key !== process.env.INGEST_KEY) return res.status(401).json({ error: 'unauthorized' });
    return res.status(200).json(await runAgent({}));
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
