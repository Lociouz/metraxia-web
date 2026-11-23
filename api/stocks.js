import { loadStocks } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  try {
    const data = await loadStocks();
    res.setHeader('cache-control', 's-maxage=30, stale-while-revalidate=60');
    res.status(200).json(data);
  } catch (e) {
    res.status(502).json({ error: 'market data unavailable', message: String(e.message || e) });
  }
}
