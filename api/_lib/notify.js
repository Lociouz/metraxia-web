import { redis } from './store.js';

const APP_URL = process.env.APP_URL || 'https://metraxia-web.vercel.app/app';

export async function telegram(method, body) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.ok ? r.json() : null;
}

/** Tells the owner on Telegram that the agent suggests a trade. Never throws: alerts must not stop the agent. */
export async function sendAlert(owner, offer) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) return;
    const raw = await redis(['GET', `mx:notify:${owner}`]);
    if (!raw) return;
    const { chatId } = JSON.parse(raw);
    const mins = Math.max(1, Math.round((offer.expiresAt - Date.now()) / 60000));
    const text = `Metraxia: your agent suggests ${offer.side} ${offer.symbol ?? 'a stock'}, about $${offer.amountUsd}.\n\n${offer.explain || offer.rationale}\n\nOpen the app to review it within ${mins} minutes. Nothing happens unless you approve it.`;
    await telegram('sendMessage', { chat_id: chatId, text, reply_markup: { inline_keyboard: [[{ text: 'Open Metraxia', url: APP_URL }]] } });
  } catch { /* ignore */ }
}
