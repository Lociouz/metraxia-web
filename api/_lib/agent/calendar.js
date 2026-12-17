const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25',
  '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31',
  '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
]);
const EARLY_CLOSE_MIN = { '2026-11-27': 13 * 60, '2026-12-24': 13 * 60, '2027-11-26': 13 * 60 };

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

export const CALENDAR_VERSION = 'nyse-2026-2027';

export function regimeAt(ms) {
  const { date, minutes, weekday } = newYorkParts(ms);
  if (weekday === 'Sat' || weekday === 'Sun' || HOLIDAYS.has(date)) return 'VOID';
  const close = EARLY_CLOSE_MIN[date] ?? 16 * 60;
  if (minutes >= 9 * 60 + 30 && minutes < close) return 'POLICED';
  const afterEnd = EARLY_CLOSE_MIN[date] ? 17 * 60 : 20 * 60;
  if ((minutes >= 4 * 60 && minutes < 9 * 60 + 30) || (minutes >= close && minutes < afterEnd)) return 'EXTENDED';
  return 'VOID';
}
