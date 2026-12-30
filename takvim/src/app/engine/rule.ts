import { dayOf, firstOfMonth, monthLength, monthOf, weekday, weekStart, ymd } from './time';

export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
/**
 * Which day of the month. The number itself is not stored: it is read from the first date of the
 * series ("the 15th", "the 3rd Tuesday"), so a rule and its start can never contradict each other.
 */
export type MonthBy = 'date' | 'nth' | 'lastday' | 'lastweekday';

export interface Rule {
  freq: Freq;
  every: number;
  /** Weekly only, 0 = Monday, sorted. */
  days: number[];
  /** Monthly and yearly only. */
  by: MonthBy;
  count: number | null;
  /** Last possible civil day, inclusive. */
  until: number | null;
}

export const MAX_COUNT = 999;
/** Nothing repeats past this day: it keeps "no more matches" from looping forever. */
const HORIZON = dayOf(2200, 1, 1);

export const newRule = (freq: Freq, day: number): Rule => ({
  freq,
  every: 1,
  days: freq === 'weekly' ? [weekday(day)] : [],
  by: 'date',
  count: null,
  until: null,
});

export const sameRule = (a: Rule | null, b: Rule | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.freq === b.freq &&
    a.every === b.every &&
    a.count === b.count &&
    a.until === b.until &&
    (a.freq !== 'weekly' || a.days.join() === b.days.join()) &&
    (a.freq === 'daily' || a.freq === 'weekly' || a.by === b.by));

export const nthInMonth = (day: number) => Math.ceil(ymd(day).d / 7);
export const isLastDay = (day: number) => ymd(day).d === monthLength(monthOf(day));
export const isLastWeekday = (day: number) => ymd(day).d + 7 > monthLength(monthOf(day));

/** The day of `month` that sits where `like` sits in its own month, or null if that month has none. */
export function placeInMonth(month: number, by: MonthBy, like: number): number | null {
  const first = firstOfMonth(month);
  const length = monthLength(month);
  if (by === 'lastday') return first + length - 1;
  if (by === 'lastweekday') {
    const last = first + length - 1;
    return last - ((weekday(last) - weekday(like) + 7) % 7);
  }
  const offset =
    by === 'date'
      ? ymd(like).d - 1
      : ((weekday(like) - weekday(first) + 7) % 7) + (nthInMonth(like) - 1) * 7;
  return offset < length ? first + offset : null;
}

/** The days in period number `n`, counted from the period that holds `anchor`. */
export function periodDays(rule: Rule, anchor: number, n: number): number[] {
  const step = n * rule.every;
  if (rule.freq === 'daily') return [anchor + step];
  if (rule.freq === 'weekly') return rule.days.map((d) => weekStart(anchor) + step * 7 + d);
  const months = rule.freq === 'yearly' ? step * 12 : step;
  const day = placeInMonth(monthOf(anchor) + months, rule.by, anchor);
  return day === null ? [] : [day];
}

const PERIOD: Record<Freq, number> = { daily: 1, weekly: 7, monthly: 31, yearly: 366 };

/** Every repeat of a series that starts on `start`, in order, from `from` to `to` (inclusive). */
export function expandRule(rule: Rule, start: number, from: number, to: number): number[] {
  const out: number[] = [];
  const end = Math.min(to, rule.until ?? HORIZON, HORIZON);
  // Without a count nobody needs the dates before `from`, so jump close to it.
  const skip =
    rule.count === null && from > start
      ? Math.max(0, Math.floor((from - start) / (PERIOD[rule.freq] * rule.every)) - 1)
      : 0;
  let seen = 0;
  for (let n = skip; ; n++) {
    const floor =
      rule.freq === 'daily'
        ? start + n * rule.every
        : rule.freq === 'weekly'
          ? weekStart(start) + n * rule.every * 7
          : firstOfMonth(monthOf(start) + n * rule.every * (rule.freq === 'yearly' ? 12 : 1));
    if (floor > end) return out;
    for (const day of periodDays(rule, start, n)) {
      if (day < start) continue;
      if (day > end) return out;
      if (rule.count !== null && ++seen > rule.count) return out;
      if (day >= from) out.push(day);
    }
  }
}

export const isOccurrence = (rule: Rule, start: number, day: number) =>
  expandRule(rule, start, day, day).length === 1;

/** First day on or after `day` that a weekly rule allows. Other rules take their pattern from the day itself. */
export function alignStart(rule: Rule, day: number): number {
  if (rule.freq !== 'weekly' || !rule.days.length) return day;
  while (!rule.days.includes(weekday(day))) day++;
  return day;
}

/**
 * Keeps the pattern that passes through `through` and walks back to the earliest repeat that is not
 * before `bound`. This is how a change made on one date in the middle of a series reaches its start.
 */
export function startThrough(rule: Rule, through: number, bound: number): number {
  let best = through;
  for (let n = 0; ; n--) {
    const days = periodDays(rule, through, n);
    for (const day of days) if (day >= bound && day < best) best = day;
    const edge = rule.freq === 'daily' ? through + n * rule.every : periodFloor(rule, through, n);
    if (edge <= bound) return best;
  }
}
const periodFloor = (rule: Rule, anchor: number, n: number) =>
  rule.freq === 'weekly'
    ? weekStart(anchor) + n * rule.every * 7
    : firstOfMonth(monthOf(anchor) + n * rule.every * (rule.freq === 'yearly' ? 12 : 1));

/** Adapts a rule when its date is moved: weekly swaps one weekday, monthly keeps "last" only if still true. */
export function followMove(rule: Rule, from: number, to: number): Rule {
  if (rule.freq === 'weekly') {
    const days = new Set(rule.days);
    days.delete(weekday(from));
    days.add(weekday(to));
    return { ...rule, days: [...days].sort((a, b) => a - b) };
  }
  return { ...rule, by: fitBy(rule.by, to) };
}

export function fitBy(by: MonthBy, day: number): MonthBy {
  if (by === 'lastday' && !isLastDay(day)) return 'date';
  if (by === 'lastweekday' && !isLastWeekday(day)) return 'nth';
  if (by === 'nth' && nthInMonth(day) === 5) return 'lastweekday';
  return by;
}
