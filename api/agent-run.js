export const config = { maxDuration: 60 };

const ADDR = /^0x[0-9a-fA-F]{40}$/;

// Runs the agent. With ?key=... (your INGEST_KEY) it runs for every wallet that has a signed mandate;
// the pinger calls it this way. With ?address=0x... and no key it runs for that one wallet, at most once a minute.
// The agent files are loaded inside the try block, so a problem there is reported instead of crashing the function.
export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  let step = 'loading storage';
  try {
    const { storeConfigured } = await import('./_lib/store.js');
    if (!storeConfigured()) return res.status(503).json({ error: 'storage not configured' });
    const key = req.headers['x-ingest-key'] || req.query?.key;
    const address = String(req.query?.address ?? '');
    const keyed = Boolean(process.env.INGEST_KEY) && key === process.env.INGEST_KEY;
    if (address && !ADDR.test(address)) return res.status(400).json({ error: 'bad address' });
    if (!address && !keyed) return res.status(401).json({ error: 'unauthorized' });
    step = 'loading the agent';
    const { runAgent } = await import('./_lib/agent/run.js');
    step = 'running the agent';
    const out = await runAgent(address ? { only: address, throttleMs: keyed ? 0 : 60000 } : { only: null });
    return res.status(200).json(out);
  } catch (e) {
    const body = { error: String((e && e.message) || e), step };
    if (req.query?.key && process.env.INGEST_KEY && req.query.key === process.env.INGEST_KEY) body.stack = String((e && e.stack) || '').split('\n').slice(0, 6);
    return res.status(500).json(body);
  }
}
