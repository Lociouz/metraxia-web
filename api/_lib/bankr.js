const GATEWAY_URL = 'https://llm.bankr.bot/v1/chat/completions';
const TIMEOUT_MS = 6000;
const MAX_CHARS = 300;

export const bankrEnabled = () => Boolean(process.env.BANKR_API_KEY);

const SYSTEM = [
  'You write one short explanation of a decision made by a stock-trading safety agent.',
  'Use only the facts you are given. Do not add any number, name or fact that is not in them.',
  'Write 1 or 2 plain sentences for a non-expert. No advice, no predictions, no hype, no emojis.',
  'Do not say "engine". Say "agent" or "safety checks". Output the sentences only.',
].join(' ');

function factsFor({ side, symbol, amountUsd, verdict, rationale, reasons }) {
  const out = [];
  out.push(`Proposed trade: ${side} ${symbol ?? 'a stock token'}, about $${amountUsd} on Base.`);
  out.push(`Safety checks result: ${verdict === 'block' ? 'blocked' : verdict === 'escalate' ? 'needs the owner to approve' : 'approved'}.`);
  if (rationale) out.push(`Why the agent proposed it: ${rationale}`);
  const msgs = (Array.isArray(reasons) ? reasons : []).map((r) => r && r.message).filter(Boolean).slice(0, 4);
  if (msgs.length) out.push(`Check messages: ${msgs.join(' | ')}`);
  return out.join('\n');
}

const numbersIn = (s) => (String(s).match(/\d+(?:\.\d+)?/g) || []).map((n) => String(parseFloat(n)));

/** Returns { text, model } or null. Never throws. */
export async function explainDecision(info) {
  const key = process.env.BANKR_API_KEY;
  if (!key) return null;
  const model = process.env.BANKR_MODEL || 'gemini-2.5-flash';
  const facts = factsFor(info);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: 120,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: facts },
        ],
      }),
    });
    if (!res.ok) return null; // for example 402 when there are no LLM credits yet
    const data = await res.json();
    let text = String(data?.choices?.[0]?.message?.content ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_CHARS) return null;
    // Real data only: every number in the sentence must come from the facts we gave it.
    const allowed = new Set(numbersIn(facts));
    if (numbersIn(text).some((n) => !allowed.has(n))) return null;
    return { text, model };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
