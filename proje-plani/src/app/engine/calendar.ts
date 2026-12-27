/**
 * Dates are whole day numbers (days since 1 January 1970, UTC), so there are no
 * time zones or daylight saving hours to trip over. The calendar maps them to a
 * second axis that counts working days only. Scheduling happens on that axis.
 */
export type Iso = string;

export interface Holiday {
  from: Iso;
  to: Iso;
  name: string;
}

const DAY_MS = 86_400_000;
/** 5 January 1970, the first Monday. */
const MONDAY = 4;
export const LONGEST_HOLIDAY = 366;

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function toDay(iso: Iso): number {
  return Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
}

export function toIso(day: number): Iso {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** True for a real date between 1970 and 2200: "2026-02-30" is not one. */
export function isIso(value: unknown): value is Iso {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const day = toDay(value);
  return day >= 0 && day < 84_000 && toIso(day) === value;
}

/** 0 = Monday … 6 = Sunday. */
export const weekday = (day: number) => mod(day - MONDAY, 7);

export class WorkCalendar {
  /** Working weekdays before Monday, Tuesday, … and before the next Monday. */
  private readonly before: number[] = [0];
  /** Holidays that fall on a working weekday, sorted. */
  private readonly closed: number[];

  constructor(
    private readonly workdays: readonly boolean[],
    holidays: readonly Holiday[] = [],
  ) {
    if (!workdays.some(Boolean)) throw new Error('A week needs at least one working day.');
    for (let i = 0; i < 7; i++) this.before.push(this.before[i] + (workdays[i] ? 1 : 0));
    const closed = new Set<number>();
    for (const { from, to } of holidays) {
      const last = Math.min(toDay(to), toDay(from) + LONGEST_HOLIDAY - 1);
      for (let d = toDay(from); d <= last; d++) if (workdays[weekday(d)]) closed.add(d);
    }
    this.closed = [...closed].sort((a, b) => a - b);
  }

  isWorking(day: number): boolean {
    return this.workdays[weekday(day)] && this.closed[this.closedBefore(day)] !== day;
  }

  /** Number of working days before `day`. A day off gets the index of the next working day. */
  indexOf(day: number): number {
    const weeks = Math.floor((day - MONDAY) / 7);
    return weeks * this.before[7] + this.before[weekday(day)] - this.closedBefore(day);
  }

  /** The working day with this index; the inverse of `indexOf`. */
  dayAt(index: number): number {
    // Each holiday passed pushes the answer one working weekday further.
    let skipped = 0;
    for (;;) {
      const day = this.weekdayAt(index + skipped);
      const passed = this.closedBefore(day + 1);
      if (passed === skipped) return day;
      skipped = passed;
    }
  }

  /** `dayAt` for a week without holidays. */
  private weekdayAt(index: number): number {
    const perWeek = this.before[7];
    const rest = mod(index, perWeek);
    const inWeek = this.before.findIndex((n, i) => n === rest && this.workdays[i]);
    return MONDAY + Math.floor(index / perWeek) * 7 + inWeek;
  }

  private closedBefore(day: number): number {
    let low = 0;
    let high = this.closed.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.closed[middle] < day) low = middle + 1;
      else high = middle;
    }
    return low;
  }
}
