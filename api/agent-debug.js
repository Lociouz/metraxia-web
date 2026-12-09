export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const need = process.env.INGEST_KEY || '';
  if (!need || String(req.query?.key ?? '') !== need) return res.status(401).json({ ok: false, error: 'key required' });
  const env = {
    AGENT_SEED: Boolean(process.env.AGENT_SEED),
    INGEST_KEY: Boolean(process.env.INGEST_KEY),
    BANKR_API_KEY: Boolean(process.env.BANKR_API_KEY),
    storageNames: Object.keys(process.env).filter((k) => /UPSTASH|KV_REST|REST_API/.test(k)),
  };
  let step = 'loading the agent files';
  try {
    const mod = await import('./_lib/agent/run.js');
    step = 'running the agent';
    const r = await mod.runAgent({ only: req.query?.address || null });
    return res.status(200).json({ ok: true, env, wallets: r.wallets, results: r.results });
  } catch (e) {
    return res.status(200).json({ ok: false, env, step, error: String((e && e.message) || e), stack: String((e && e.stack) || '').split('\n').slice(0, 6) });
  }
}
