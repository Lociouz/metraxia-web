/**
 * MANDATE COMPILER (deterministic version).
 * Turns the owner's plain-English rules into structured settings, shows what it understood,
 * and REJECTS anything it cannot express as a deterministic rule. It never guesses.
 *
 * This version uses patterns, so it works offline and is fully testable. An LLM front-end
 * can be added later (RUNBOOK, optional step): it would only propose rule text, and every
 * rule would still have to pass through this same strict path and be confirmed by the owner.
 */

export const DEFAULT_MANDATE_TEXT =
  'Hold AAPL, NVDA and TSLA. No single stock above 20%. Never sell AAPL below $150. ' +
  'Rebalance weekly. Ask me before any trade above $500. ' +
  'Do not trade a stock while its reference price is stale or a corporate action is in progress.';

const EVERY = { daily: 1, weekly: 7, monthly: 30 };

export function compileMandate(text, { registry }) {
  const input = { allowlist: [], priceFloors: {} };
  const understood = [];
  const rejected = [];
  const sentences = text.split(/(?<=[.;\n])\s+|\n+/).map((s) => s.trim().replace(/[.;]+$/, '')).filter(Boolean);

  for (const s of sentences) {
    let m;
    if ((m = s.match(/^(?:hold|own|trade|invest in)\s+(.+)$/i))) {
      const symbols = m[1].split(/,|\band\b|&/i).map((x) => x.trim().toUpperCase()).filter(Boolean);
      const unknown = symbols.filter((x) => !registry[x]);
      if (unknown.length) { rejected.push({ text: s, reason: `Unknown stock(s): ${unknown.join(', ')}. Only stocks in the issuer's token list can be allowlisted.` }); continue; }
      for (const sym of symbols) input.allowlist.push({ symbol: sym, address: registry[sym] });
      understood.push(`Approved stocks: ${symbols.join(', ')} (matched to token addresses, never by ticker alone)`);
    } else if (/%/.test(s) && /\b(single|one|any|each|per)\s+(stock|position)\b/i.test(s) && /(above|more than|over|max|exceed|at most|no more)/i.test(s) && (m = s.match(/(\d+(?:\.\d+)?)\s*%/))) {
      input.maxPositionPct = Number(m[1]);
      understood.push(`No single stock above ${m[1]}% of the portfolio`);
    } else if ((m = s.match(/^(?:never|don'?t|do not)\s+sell\s+([A-Za-z]+)\s+(?:below|under)\s+\$?(\d+(?:\.\d+)?)/i))) {
      const sym = m[1].toUpperCase();
      if (!registry[sym]) { rejected.push({ text: s, reason: `Unknown stock ${sym}.` }); continue; }
      input.priceFloors[registry[sym]] = Number(m[2]);
      understood.push(`Never sell ${sym} below $${m[2]} per share (multiplier-adjusted)`);
    } else if ((m = s.match(/rebalance\s+(daily|weekly|monthly)/i))) {
      input.rebalance = { everyDays: EVERY[m[1].toLowerCase()] };
      understood.push(`Rebalance ${m[1].toLowerCase()}`);
    } else if ((m = s.match(/(?:ask me|approval|approve|confirm).*?(?:above|over|more than)\s+\$?(\d+(?:\.\d+)?)/i))) {
      input.approvalAboveUsd = Number(m[1]);
      understood.push(`Ask for the owner's approval above $${m[1]} per trade`);
    } else if (/(?:don'?t|do not|never)\s+trade/i.test(s) && /(stale|corporate action)/i.test(s)) {
      understood.push('No trading while the reference price is stale or a corporate action is in progress (always on)');
    } else {
      rejected.push({ text: s, reason: 'Cannot be expressed as a deterministic rule yet. Reword it as a limit, a price, a schedule or an approval threshold.' });
    }
  }
  if (!input.allowlist.length) rejected.push({ text: '(whole mandate)', reason: 'No approved stocks were found. Start with "Hold AAPL, NVDA and TSLA."' });
  return { mandateInput: input, understood, rejected, ok: rejected.length === 0 };
}
