const cache = new Map();

export async function secondPrice(ticker, now = Date.now(), f = globalThis.fetch) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return { status: 'off' };
  const hit = cache.get(ticker);
  if (hit && now - hit.at < 60000) return hit.value;
  let value;
  try {
    const r = await f(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(ticker)}`, { headers: { 'X-Finnhub-Token': key } });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const price = Number(j.c);
    if (!(price > 0)) throw new Error('no price');
    value = { status: 'ok', price, at: Number(j.t) > 0 ? Number(j.t) * 1000 : now };
  } catch {
    value = { status: 'error' };
  }
  cache.set(ticker, { at: now, value });
  return value;
}
