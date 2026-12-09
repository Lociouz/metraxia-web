import { randomBytes } from 'node:crypto';
import { redis, storeConfigured } from './_lib/store.js';
import { verifyOwner } from './_lib/ownerSig.js';

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const fail = (res, code, error) => res.status(code).json({ ok: false, error });

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  try {
    if (req.method === 'GET') {
      const a = String(req.query?.address ?? '').toLowerCase();
      if (!ADDR.test(a)) return fail(res, 400, 'bad address');
      return res.status(200).json({ ok: true, linked: Boolean(await redis(['GET', `mx:notify:${a}`])), available: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME) });
    }
    if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
    const { address, action, message, signature } = req.body ?? {};
    if (action !== 'alerts-on' && action !== 'alerts-off') return fail(res, 400, 'bad request');
    const bad = await verifyOwner({ address, action, message, signature });
    if (bad) return fail(res, bad === 'bad request' ? 400 : 401, bad);
    const owner = String(address).toLowerCase();
    if (action === 'alerts-off') {
      const raw = await redis(['GET', `mx:notify:${owner}`]);
      if (raw) {
        try { await redis(['DEL', `mx:tgchat:${JSON.parse(raw).chatId}`]); } catch { /* ignore */ }
        await redis(['DEL', `mx:notify:${owner}`]);
      }
      return res.status(200).json({ ok: true, linked: false });
    }
    if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_BOT_USERNAME) return fail(res, 503, 'Alerts are not set up on the server yet.');
    const token = randomBytes(12).toString('hex');
    await redis(['SET', `mx:tglink:${token}`, owner, 'EX', '900']);
    return res.status(200).json({ ok: true, link: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${token}` });
  } catch (e) {
    return fail(res, 502, 'Could not do that: ' + String(e.message || e));
  }
}
