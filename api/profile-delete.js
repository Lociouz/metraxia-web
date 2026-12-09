import { redis, storeConfigured } from './_lib/store.js';
import { verifyOwner } from './_lib/ownerSig.js';

const fail = (res, code, error) => res.status(code).json({ ok: false, error });

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  const { address, action, message, signature } = req.body ?? {};
  if (action !== 'delete') return fail(res, 400, 'bad request');
  const bad = await verifyOwner({ address, action, message, signature });
  if (bad) return fail(res, bad === 'bad request' ? 400 : 401, bad);
  const owner = String(address).toLowerCase();
  try {
    const raw = await redis(['GET', `mx:notify:${owner}`]);
    if (raw) { try { await redis(['DEL', `mx:tgchat:${JSON.parse(raw).chatId}`]); } catch { /* ignore */ } }
    for (const k of ['mandate', 'agent', 'head', 'rcpt', 'halt', 'notify', 'lock']) await redis(['DEL', `mx:${k}:${owner}`]);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, 502, 'Could not delete: ' + String(e.message || e));
  }
}
