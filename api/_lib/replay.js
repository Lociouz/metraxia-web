import { compileMandate } from '../../src/app/compile.js';
import { createMandate } from './agent/mandate.js';
import { proposeRebalance } from './agent/rebalancer.js';
import { evaluate } from './agent/engine.js';
import { isUsMarketOpen } from './agent/calendar.js';
import { totalValue } from './agent/checks.js';

const addrOf = (i) => '0x' + (i + 1).toString(16).padStart(40, '0');
const DAY = 24 * 3600 * 1000;

export function replayMandate({ text, candles, multipliers = {}, startUsd = 1000 }) {
  const tickers = Object.keys(candles);
  if (!tickers.length) throw new Error('No past prices to replay.');
  const registry = Object.fromEntries(tickers.map((t, i) => [t, addrOf(i)]));
  const c = compileMandate(String(text ?? ''), { registry });
  if (!c.ok) throw new Error('Your rules could not be read. Compile them first.');
  const mandate = createMandate({ ...c.mandateInput, owner: '0x' + '2'.repeat(40), jurisdictionAttested: true }, 1);
  const names = mandate.allowlist.map((a) => a.symbol);
  const byTicker = Object.fromEntries(mandate.allowlist.map((a) => [a.symbol, a.address]));
  for (const n of names) if (!candles[n]?.length) throw new Error('No past prices for ' + n + '.');

  const priceAt = {};
  for (const n of names) priceAt[n] = new Map(candles[n].map((k) => [k.t, k.c]));
  const times = [...priceAt[names[0]].keys()].filter((t) => names.every((n) => priceAt[n].has(t))).sort((a, b) => a - b);
  if (times.length < 2) throw new Error('Not enough past prices to replay.');

  const every = Math.max(1, Math.round(mandate.rebalance?.everyDays ?? 7));
  let cash = startUsd;
  const units = {};
  const stat = { proposals: 0, allowed: 0, asked: 0, blocked: 0 };
  const reasons = new Map();

  times.forEach((t, i) => {
    if (i % every !== 0) return;
    const now = t + 16 * 3600 * 1000;
    for (let k = 0; k < 6; k++) {
      const tokens = {};
      const positions = {};
      for (const n of names) {
        const a = byTicker[n];
        const price = priceAt[n].get(t);
        tokens[a] = { symbol: n, multiplier: Number(multipliers[n]) || 1, refPrice: price, refUpdatedAt: now, paused: false, dexPrice: price, poolDepthUsd: 1e9 };
        if (units[a]) positions[a] = { rawBalance: units[a] };
      }
      const state = { now, marketOpen: isUsMarketOpen(now), portfolio: { cashUsd: cash, positions }, tokens };
      if (!(totalValue(state) > 0)) return;
      const proposal = proposeRebalance({ state, mandate, now: now + k, cfg: { maxTradeUsd: 100, minTradeUsd: 10 } });
      if (!proposal) return;
      stat.proposals += 1;
      const d = evaluate({ mandate, proposal, state });
      if (d.verdict === 'block') {
        stat.blocked += 1;
        for (const r of d.reasons) { const e = reasons.get(r.code) ?? { code: r.code, message: r.message, count: 0 }; e.count += 1; reasons.set(r.code, e); }
        return;
      }
      stat[d.verdict === 'approve' ? 'allowed' : 'asked'] += 1;
      const price = tokens[proposal.token].refPrice;
      if (proposal.side === 'buy') { cash -= proposal.amountUsd; units[proposal.token] = (units[proposal.token] ?? 0) + proposal.amountUsd / price; }
      else { const sold = Math.min(units[proposal.token] ?? 0, proposal.amountUsd / price); cash += sold * price; units[proposal.token] = (units[proposal.token] ?? 0) - sold; }
    }
  });

  const last = times[times.length - 1];
  const value = names.map((n) => ({ ticker: n, usd: (units[byTicker[n]] ?? 0) * priceAt[n].get(last) }));
  const total = cash + value.reduce((s, v) => s + v.usd, 0);
  return {
    days: Math.round((last - times[0]) / DAY) + 1,
    ...stat,
    reasons: [...reasons.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    final: [...value.map((v) => ({ name: v.ticker, pct: total > 0 ? Math.round((v.usd / total) * 1000) / 10 : 0 })), { name: 'Cash', pct: total > 0 ? Math.round((cash / total) * 1000) / 10 : 100 }],
  };
}
