// The 14 engine checks, in the order the engine runs them (src/engine/checks.js).
export const CHECKS = [
  ['halt', 'Halt', 'Trading is halted, so nothing runs'],
  ['jurisdiction', 'Region', "The owner's region is confirmed"],
  ['allowlist', 'Real tokens only', 'Only token addresses you allowed, matched by address'],
  ['funds', 'Funds', 'Enough cash or holding for the trade'],
  ['token_state', 'Corporate actions', 'Paused while a split, dividend or multiplier change is in progress'],
  ['reference_staleness', 'Fresh prices', 'Stale reference prices are caught, even off-hours'],
  ['deviation', 'Price gap', 'Blocks trades when market and reference prices drift apart'],
  ['off_hours_size', 'Off-hours size', 'Trades stay small while the market is closed'],
  ['liquidity', 'Pool depth', 'Order size is checked against liquidity and slippage'],
  ['position_cap', 'Multiplier-aware caps', 'Position limits stay true after splits and dividends'],
  ['price_floor', 'Price floor', "No sale below the owner's floor price"],
  ['trade_limit', 'Trade limit', 'Nothing above the hard per-trade limit'],
  ['rebalance_cooldown', 'Cooldown', 'No rebalancing too soon after the last trade'],
  ['approval_threshold', 'Your signature', 'Over the limit, the owner must sign that exact trade'],
];
export const CHECK_COUNT = CHECKS.length; // 14
