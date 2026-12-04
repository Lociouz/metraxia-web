/**
 * US equity market hours (regular session). No dependencies: uses Intl for New York time.
 * 2026 holiday list is written from memory: VERIFY it against the official NYSE holiday
 * calendar before relying on it.
 */
const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25',
  '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
]);
const EARLY_CLOSE_MIN = { '2026-11-27': 13 * 60, '2026-12-24': 13 * 60 }; // 1:00pm ET

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
});

export function newYorkParts(ms) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
}

export function isUsMarketOpen(ms) {
  const { date, minutes, weekday } = newYorkParts(ms);
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  if (HOLIDAYS.has(date)) return false;
  const close = EARLY_CLOSE_MIN[date] ?? 16 * 60;
  return minutes >= 9 * 60 + 30 && minutes < close;
}
