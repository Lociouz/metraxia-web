import { redis } from './_lib/store.js';
import { telegram } from './_lib/notify.js';

const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).json({ ok: false });
  try {
    const msg = req.body?.message;
    const chatId = msg?.chat?.id;
    const text = String(msg?.text ?? '').trim();
    if (!chatId) return res.status(200).json({ ok: true });
    const start = /^\/start(?:@\w+)?\s+([0-9a-f]{24})$/i.exec(text);
    if (start) {
      const owner = await redis(['GET', `mx:tglink:${start[1].toLowerCase()}`]);
      if (!owner) await telegram('sendMessage', { chat_id: chatId, text: 'This link expired. Turn alerts on again in the Metraxia app.' });
      else {
        await redis(['SET', `mx:notify:${owner}`, JSON.stringify({ chatId, at: Date.now() })]);
        await redis(['SET', `mx:tgchat:${chatId}`, owner]);
        await redis(['DEL', `mx:tglink:${start[1].toLowerCase()}`]);
        await telegram('sendMessage', { chat_id: chatId, text: `Alerts are on for wallet ${short(owner)}. I will message you when your agent suggests a trade. Send /stop to turn them off.` });
      }
    } else if (/^\/stop/i.test(text)) {
      const owner = await redis(['GET', `mx:tgchat:${chatId}`]);
      if (owner) { await redis(['DEL', `mx:notify:${owner}`]); await redis(['DEL', `mx:tgchat:${chatId}`]); }
      await telegram('sendMessage', { chat_id: chatId, text: 'Alerts are off.' });
    } else {
      await telegram('sendMessage', { chat_id: chatId, text: 'This bot sends Metraxia trade alerts. Turn them on in the app: Settings, Alerts.' });
    }
  } catch { /* always answer 200 so Telegram does not retry */ }
  return res.status(200).json({ ok: true });
}
