/**
 * Two kinds of time, kept apart on purpose:
 *  - a civil day is a whole number (days since 1970-01-01) and a wall time is minutes after midnight,
 *  - an instant is milliseconds since the epoch.
 * Only this file converts between them, and it always needs a time zone to do so.
 */
export const MINUTE = 60_000;
export const DAY = 86_400_000;
export const DAY_MIN = 1440;

export interface Ymd {
  y: number;
  /** 1 to 12 */
  m: number;
  d: number;
}
export interface Wall {
  day: number;
  min: number;
}

export const dayOf = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / DAY);

export function ymd(day: number): Ymd {
  const t = new Date(day * DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** 0 = Monday … 6 = Sunday */
export const weekday = (day: number) => (((day + 3) % 7) + 7) % 7;
export const weekStart = (day: number) => day - weekday(day);

/** Months since year 0, so that "three months later" is an addition. */
export const monthOf = (day: number) => {
  const { y, m } = ymd(day);
  return y * 12 + m - 1;
};
export const firstOfMonth = (month: number) => dayOf(Math.floor(month / 12), (month % 12) + 1, 1);
export const monthLength = (month: number) => firstOfMonth(month + 1) - firstOfMonth(month);

const formats = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, Map<number, number>>();
const HALF_HOUR = 30 * MINUTE;

function readOffset(ms: number, zone: string): number {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const { type, value } of f.formatToParts(ms)) p[type] = Number(value);
  const wall = Date.UTC(p['year'], p['month'] - 1, p['day'], p['hour'], p['minute'], p['second']);
  return Math.round((wall - Math.floor(ms / 1000) * 1000) / MINUTE);
}

/** Minutes the zone is ahead of UTC at an instant. Clock changes fall on half hours, so that is the cache key. */
export function offsetAt(ms: number, zone: string): number {
  let cache = offsets.get(zone);
  if (!cache) offsets.set(zone, (cache = new Map()));
  const slot = Math.floor(ms / HALF_HOUR);
  let value = cache.get(slot);
  if (value === undefined) cache.set(slot, (value = readOffset(slot * HALF_HOUR, zone)));
  return value;
}

export function toWall(ms: number, zone: string): Wall {
  const total = Math.floor(ms / MINUTE) + offsetAt(ms, zone);
  const day = Math.floor(total / DAY_MIN);
  return { day, min: total - day * DAY_MIN };
}

/**
 * Wall time in a zone → instant. A time that happens twice (clocks go back) is the first one.
 * A time that never happens (clocks go forward) moves on by the length of the gap, as RFC 5545 asks.
 */
export function toInstant(day: number, min: number, zone: string): number {
  const asUtc = day * DAY + min * MINUTE;
  const before = asUtc - offsetAt(asUtc - DAY, zone) * MINUTE;
  if (toUtcWall(before, zone) === asUtc) return before;
  const after = asUtc - offsetAt(asUtc + DAY, zone) * MINUTE;
  return toUtcWall(after, zone) === asUtc ? after : before;
}
const toUtcWall = (ms: number, zone: string) => ms + offsetAt(ms, zone) * MINUTE;

export interface ClockChange {
  zone: string;
  at: number;
  /** Minutes: positive when clocks go forward. */
  by: number;
  /** Offset from UTC after the change. */
  offset: number;
}

export function clockChanges(zone: string, from: number, to: number): ClockChange[] {
  const found: ClockChange[] = [];
  for (let t = from; t < to; t += DAY) {
    let low = t;
    let high = Math.min(t + DAY, to);
    const start = offsetAt(low, zone);
    if (offsetAt(high, zone) === start) continue;
    while (high - low > MINUTE) {
      const mid = Math.floor((low + high) / 2 / MINUTE) * MINUTE;
      if (offsetAt(mid, zone) === start) low = mid;
      else high = mid;
    }
    const offset = offsetAt(high, zone);
    found.push({ zone, at: high, by: offset - start, offset });
  }
  return found;
}

export function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function allZones(): string[] {
  const list = Intl.supportedValuesOf?.('timeZone') ?? [];
  return [...new Set(['UTC', ...list])];
}

export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
