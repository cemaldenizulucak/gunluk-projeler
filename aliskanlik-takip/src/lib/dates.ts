/**
 * Calendar-day helpers. A day is stored as a local "YYYY-MM-DD" key, so a habit
 * ticked at 23:59 in Istanbul stays on that day no matter the time zone of the
 * server or the DST change. Arithmetic is done in UTC on the key itself, which
 * means every day is exactly 24h long and there are no off-by-one surprises.
 */
export type DayKey = string;

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of a Date. */
export function toKey(d: Date): DayKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDayKey(value: string): boolean {
  const m = KEY_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function toUtc(key: DayKey): number {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error(`Invalid day key: ${key}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtc(ms: number): DayKey {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key: DayKey, n: number): DayKey {
  return fromUtc(toUtc(key) + n * DAY_MS);
}

/** b - a in whole days. */
export function diffDays(a: DayKey, b: DayKey): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday (same as Date#getDay). */
export function weekday(key: DayKey): number {
  return new Date(toUtc(key)).getUTCDay();
}

/** Monday of the week that contains `key`. */
export function startOfWeek(key: DayKey): DayKey {
  return addDays(key, -((weekday(key) + 6) % 7));
}

/** Inclusive list of keys from `from` to `to`. */
export function daysBetween(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function monthOf(key: DayKey): number {
  return Number(key.slice(5, 7)) - 1;
}

/** "Mon, Dec 8" */
export function formatDay(key: DayKey): string {
  return `${WEEKDAY_SHORT[weekday(key)]}, ${MONTH_SHORT[monthOf(key)]} ${Number(key.slice(8))}`;
}

/** "Monday, December 8, 2026" for screen readers and headings. */
export function formatLong(key: DayKey): string {
  return new Date(toUtc(key)).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Milliseconds until the next local midnight (used to roll "today" over). */
export function msUntilMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}
