import { positionValue } from './checks.js';

const RE_PROPOSE_MS = 30 * 60 * 1000;
const MIN_SELL_USD = 0.25;

/**
 * The owner's price rules ("Sell all AAPL when its price falls to $140"). Pure and deterministic.
 * A rule fires when its price condition is true and the owner still holds the stock. It never sells:
 * it only returns a proposal, which goes through the 14 checks and then waits for the owner's approval.
 * A rule that fired is quiet until the price moves back across its line, unless nothing was sold
 * and 30 minutes have passed (so a missed offer is offered again, but a half-sold position is not).
 */
export function proposeSellRule({ state, mandate, rows, sellState = {}, now }) {
  const next = { ...sellState };
  let proposal = null;
  for (const r of mandate.sellRules ?? []) {
    const id = `${r.symbol}-${r.side}-${r.priceUsd}-${r.qty.type === 'all' ? 'all' : r.qty.pct}`;
    const t = state.tokens[r.address];
    const price = t ? Number(t.refPrice) : NaN;
    const row = rows.find((x) => x.address === r.address);
    if (!(price > 0) || !row) continue;
    const hit = r.side === 'stop' ? price <= r.priceUsd : price >= r.priceUsd;
    if (!hit) { delete next[id]; continue; }
    const value = positionValue(state, r.address);
    if (!(value > 0)) continue;
    const st = next[id];
    const fires = !st || (row.units >= st.baseUnits * 0.98 && now - st.at >= RE_PROPOSE_MS);
    if (!fires || proposal) continue;
    const pct = r.qty.type === 'all' ? 99 : r.qty.pct; // "all" keeps a 1% margin so the swap never asks for more than the balance
    const amountUsd = Math.floor(value * pct) / 100;
    if (!(amountUsd >= MIN_SELL_USD)) continue;
    next[id] = st ? { ...st, at: now } : { baseUnits: row.units, at: now };
    const what = r.qty.type === 'all' ? 'all of your holding' : `${r.qty.pct}% of your holding`;
    proposal = {
      id: `sr-${r.symbol.toLowerCase()}-${now}`,
      side: 'sell',
      token: r.address,
      amountUsd,
      kind: 'discretionary',
      rationale: `Your ${r.side === 'stop' ? 'stop-loss' : 'take-profit'} rule fired: ${r.symbol} is at $${price.toFixed(2)}, ${r.side === 'stop' ? 'at or below' : 'at or above'} your $${r.priceUsd}. I propose selling ${what}, about $${amountUsd.toFixed(2)}.`,
    };
  }
  return { proposal, sellState: next };
}
