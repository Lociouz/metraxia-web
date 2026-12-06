/**
 * MANDATE COMPILER (deterministic version).
 * Turns the owner's plain-English rules into structured settings, shows what it understood,
 * and REJECTS anything it cannot express as a deterministic rule. It never guesses.
 *
 * Safety design: every rule must match one of a few fixed sentence forms from start to end.
 * Anything else is rejected, so a sentence cannot be half-read. That also means negations and
 * exceptions ("don't ask me...", "...unless...") can never be turned into the opposite rule.
 * Two different values for the same rule are rejected. After reading, the compiler writes the
 * rules back out as plain English from the structured result and reads that text again. If the
 * second reading does not give exactly the same rules, the whole mandate is rejected.
 */

export const DEFAULT_MANDATE_TEXT =
  'Hold AAPL, NVDA and TSLA. No single stock above 20%. Never sell AAPL below $150. ' +
  'Rebalance weekly. Ask me before any trade above $500. ' +
  'Do not trade a stock while its reference price is stale or a corporate action is in progress.';

// Must match DEFAULTS.hardTradeLimitUsd in the agent's mandate.js: nothing above it is ever allowed.
const HARD_LIMIT_USD = 5000;

const EVERY = { daily: 1, weekly: 7, monthly: 30 };
const EVERY_UNIT = { day: 'daily', week: 'weekly', month: 'monthly' };
const NAME = { 1: 'daily', 7: 'weekly', 30: 'monthly' };

const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)';
const MONEY = `\\$?${NUM}`;
const PCT = `${NUM}\\s*%`;
const ABOVE = '(?:above|over|more than|greater than|larger than|exceeding)';
const COND = '(?:(?:its|the)\\s+(?:reference\\s+)?price\\s+is\\s+stale|a\\s+corporate\\s+action\\s+is\\s+(?:in\\s+progress|open|happening))';

const RE = {
  hold: /^(?:hold|own|trade|invest in)\s+(.+)$/i,
  cap1: new RegExp(`^(?:no|never)\\s+(?:single|one|individual|any single)\\s+(?:stock|position)\\s+${ABOVE}\\s+${PCT}(?:\\s+of\\s+(?:the\\s+)?(?:portfolio|account))?$`, 'i'),
  cap2: new RegExp(`^(?:no more than|at most|max(?:imum)?(?: of)?)\\s+${PCT}\\s+(?:in|per|on)\\s+(?:any\\s+|each\\s+|one\\s+|a\\s+)?(?:single\\s+)?(?:stock|position)$`, 'i'),
  floor: new RegExp(`^(?:never|don'?t|do not)\\s+sell\\s+([A-Za-z.]+)\\s+(?:below|under)\\s+${MONEY}(?:\\s+(?:a|per)\\s+share)?$`, 'i'),
  rebal1: /^rebalance\s+(?:(?:my\s+)?(?:portfolio|stocks)\s+)?(daily|weekly|monthly)$/i,
  rebal2: /^rebalance\s+(?:every|each)\s+(day|week|month)$/i,
  approve: new RegExp(`^(?:ask me|check with me|get my approval|require my approval)\\s+(?:before|for|on)\\s+(?:any\\s+|every\\s+)?trades?\\s+${ABOVE}\\s+${MONEY}$`, 'i'),
  always: new RegExp(`^(?:do not|don'?t|never)\\s+trade\\s+(?:a\\s+stock\\s+|any\\s+stock\\s+)?(?:while|when)\\s+${COND}(?:\\s+or\\s+${COND})?$`, 'i'),
};

const num = (s) => Number(String(s).replace(/,/g, ''));
const clean = (text) =>
  String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .split(/(?<=[.;\n])\s+|\n+/)
    .map((s) => s.trim().replace(/[.;]+$/, '').replace(/\s+/g, ' '))
    .filter(Boolean);

const EXAMPLES =
  'Reword it like one of these: "No single stock above 20%." "Never sell AAPL below $150." "Rebalance weekly." "Ask me before any trade above $500."';

/** Rules, written back out as plain English from the structured result. */
function readBackOf(input) {
  const parts = [`Hold ${input.allowlist.map((a) => a.symbol).join(', ')}.`];
  if (input.maxPositionPct !== undefined) parts.push(`No single stock above ${input.maxPositionPct}%.`);
  for (const [addr, usd] of Object.entries(input.priceFloors)) {
    const sym = input.allowlist.find((a) => a.address === addr)?.symbol;
    if (sym) parts.push(`Never sell ${sym} below $${usd}.`);
  }
  if (input.rebalance) parts.push(`Rebalance ${NAME[input.rebalance.everyDays]}.`);
  if (input.approvalAboveUsd !== undefined) parts.push(`Ask me before any trade above $${input.approvalAboveUsd}.`);
  return parts.join(' ');
}

const signature = (input) =>
  JSON.stringify({
    a: input.allowlist.map((x) => `${x.symbol}:${x.address}`),
    c: input.maxPositionPct ?? null,
    f: Object.entries(input.priceFloors).sort(),
    r: input.rebalance?.everyDays ?? null,
    p: input.approvalAboveUsd ?? null,
  });

function readOnce(text, registry) {
  const input = { allowlist: [], priceFloors: {} };
  const understood = [];
  const rejected = [];
  const reject = (s, reason) => rejected.push({ text: s, reason });
  const sentences = clean(text);
  const state = {};
  let alwaysOn = false;

  const single = (key, value, s, label, line) => {
    if (state[key] !== undefined) {
      if (state[key] !== value) reject(s, `This conflicts with an earlier rule about ${label}. Say it once.`);
      return; // the same rule said twice is ignored
    }
    state[key] = value;
    understood.push(line);
  };

  // Stocks named in "Hold ..." sentences, so a price floor can be checked against them.
  const held = new Set();
  for (const s of sentences) {
    const m = s.match(RE.hold);
    if (!m) continue;
    for (const x of m[1].split(/,|\band\b|&/i).map((y) => y.trim().toUpperCase()).filter(Boolean)) if (registry[x]) held.add(x);
  }

  for (const s of sentences) {
    let m;
    if ((m = s.match(RE.hold))) {
      const symbols = m[1].split(/,|\band\b|&/i).map((x) => x.trim().toUpperCase()).filter(Boolean);
      const unknown = symbols.filter((x) => !/^[A-Z][A-Z.]{0,5}$/.test(x) || !registry[x]);
      if (!symbols.length || unknown.length) {
        reject(s, `Unknown stock(s): ${unknown.join(', ') || '(none named)'}. Only stocks in the issuer's token list can be allowlisted.`);
        continue;
      }
      for (const sym of symbols) if (!input.allowlist.some((a) => a.symbol === sym)) input.allowlist.push({ symbol: sym, address: registry[sym] });
      understood.push(`Approved stocks: ${symbols.join(', ')} (matched to token addresses, never by ticker alone)`);
    } else if ((m = s.match(RE.cap1) || s.match(RE.cap2))) {
      const n = num(m[1]);
      if (!(n > 0 && n <= 100)) { reject(s, 'A cap per stock must be more than 0% and at most 100%.'); continue; }
      single('cap', n, s, 'the cap per stock', `No single stock above ${n}% of the portfolio`);
    } else if ((m = s.match(RE.floor))) {
      const sym = m[1].toUpperCase();
      const usd = num(m[2]);
      if (!registry[sym]) { reject(s, `Unknown stock ${sym}.`); continue; }
      if (!held.has(sym)) { reject(s, `${sym} is not in your approved stocks. Add it to the "Hold ..." rule first.`); continue; }
      if (!(usd > 0)) { reject(s, 'A price floor must be more than $0.'); continue; }
      const addr = registry[sym];
      if (input.priceFloors[addr] !== undefined) {
        if (input.priceFloors[addr] !== usd) reject(s, `This conflicts with an earlier price floor for ${sym}. Say it once.`);
        continue;
      }
      input.priceFloors[addr] = usd;
      understood.push(`Never sell ${sym} below $${usd} per share (multiplier-adjusted)`);
    } else if ((m = s.match(RE.rebal1) || s.match(RE.rebal2))) {
      const word = m[1].toLowerCase();
      const name = EVERY[word] ? word : EVERY_UNIT[word];
      single('rebalance', EVERY[name], s, 'how often to rebalance', `Rebalance ${name}`);
    } else if ((m = s.match(RE.approve))) {
      const usd = num(m[1]);
      if (!(usd > 0 && usd <= HARD_LIMIT_USD)) { reject(s, `The approval amount must be above $0 and at most $${HARD_LIMIT_USD.toLocaleString('en-US')}, the limit no trade can exceed.`); continue; }
      single('approve', usd, s, 'when to ask for approval', `Ask for the owner's approval above $${usd} per trade`);
    } else if (RE.always.test(s)) {
      if (!alwaysOn) understood.push('No trading while the reference price is stale or a corporate action is in progress (always on)');
      alwaysOn = true;
    } else {
      reject(s, `Cannot be read safely as a rule. ${EXAMPLES}`);
    }
  }

  if (state.cap !== undefined) input.maxPositionPct = state.cap;
  if (state.rebalance !== undefined) input.rebalance = { everyDays: state.rebalance };
  if (state.approve !== undefined) input.approvalAboveUsd = state.approve;
  if (!input.allowlist.length) reject('(whole mandate)', 'No approved stocks were found. Start with "Hold AAPL, NVDA and TSLA."');
  return { input, understood, rejected };
}

export function compileMandate(text, { registry }) {
  const first = readOnce(text, registry);
  let { rejected } = first;
  let readBack = '';
  if (!rejected.length) {
    // Read it back: write the rules out as plain English, read that again, and demand the same result.
    readBack = readBackOf(first.input);
    const again = readOnce(readBack, registry);
    if (again.rejected.length || signature(again.input) !== signature(first.input)) {
      rejected = [{ text: '(whole mandate)', reason: 'Could not confirm what these rules mean. Reword them using the examples.' }];
      readBack = '';
    }
  }
  return { mandateInput: first.input, understood: first.understood, rejected, ok: rejected.length === 0, readBack };
}
