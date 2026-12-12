import { addDays, daysBetween, diffDays, startOfWeek, weekday, type DayKey } from './dates';

export const COLORS = {
  emerald: '#10b981',
  sky: '#0ea5e9',
  violet: '#8b5cf6',
  amber: '#f59e0b',
  rose: '#f43f5e',
  teal: '#14b8a6',
} as const;
export type HabitColor = keyof typeof COLORS;
export const COLOR_NAMES = Object.keys(COLORS) as HabitColor[];

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: HabitColor;
  /** Weekdays the habit is planned for, 0 = Sunday … 6 = Saturday. */
  days: number[];
  createdAt: DayKey;
  archived: boolean;
  /** Days the habit was done, sorted ascending, no duplicates. */
  done: DayKey[];
}

export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];

export function isScheduled(habit: Pick<Habit, 'days'>, key: DayKey): boolean {
  return habit.days.includes(weekday(key));
}

/** Adds or removes `key` from a sorted list without mutating it. */
export function toggleDay(done: readonly DayKey[], key: DayKey): DayKey[] {
  if (done.includes(key)) return done.filter((k) => k !== key);
  return [...done, key].sort();
}

/** Human summary of a schedule: "Every day", "Weekdays", "Mon, Wed, Fri". */
export function describeDays(days: readonly number[]): string {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return 'Every day';
  if (set.join() === WEEKDAYS.join()) return 'Weekdays';
  if (set.join() === '0,6') return 'Weekends';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // Show Monday first, the way most people read a week.
  return [...set].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => names[d]).join(', ');
}

/**
 * Current streak, counted backwards from today.
 * - A scheduled day that was done adds 1, a scheduled day that was missed ends the streak.
 * - Days off (not scheduled) never break it; doing the habit on a day off still adds 1.
 * - Today is still "in progress": if it is scheduled but not done yet, the streak is
 *   counted from yesterday so the number does not drop to 0 every morning.
 */
export function currentStreak(habit: Habit, today: DayKey): number {
  const done = new Set(habit.done);
  if (habit.days.length === 0) return 0;
  let streak = 0;
  let k = today;
  if (!done.has(k)) k = addDays(k, -1);
  const stop = habit.done[0] ?? today;
  for (; k >= stop; k = addDays(k, -1)) {
    if (done.has(k)) streak++;
    else if (isScheduled(habit, k)) break;
  }
  return streak;
}

/** Longest run of done days in the habit's history, with the same rules as currentStreak. */
export function bestStreak(habit: Habit, today: DayKey): number {
  if (habit.done.length === 0) return 0;
  const done = new Set(habit.done);
  let best = 0;
  let run = 0;
  for (const k of daysBetween(habit.done[0]!, today)) {
    if (done.has(k)) {
      run++;
      best = Math.max(best, run);
    } else if (isScheduled(habit, k) && k !== today) {
      run = 0;
    }
  }
  return best;
}

/**
 * Share of planned days that were done in the last `window` days (today included),
 * never looking before the habit existed. null when nothing was planned yet.
 */
export function completionRate(habit: Habit, today: DayKey, window = 30): number | null {
  const first = [habit.createdAt, habit.done[0] ?? habit.createdAt].sort()[0]!;
  let from = addDays(today, -(window - 1));
  if (first > from) from = first;
  if (from > today) return null;
  const done = new Set(habit.done);
  let planned = 0;
  let hit = 0;
  for (const k of daysBetween(from, today)) {
    if (!isScheduled(habit, k)) continue;
    // A planned day that is still open today does not count against you.
    if (k === today && !done.has(k)) continue;
    planned++;
    if (done.has(k)) hit++;
  }
  return planned === 0 ? null : hit / planned;
}

export function dueOn(habits: readonly Habit[], key: DayKey): Habit[] {
  return habits.filter((h) => !h.archived && isScheduled(h, key));
}

export interface DayScore {
  planned: number;
  done: number;
}

/** For each day: how many active habits were planned and how many were done. */
export function dayScores(habits: readonly Habit[], from: DayKey, to: DayKey): Map<DayKey, DayScore> {
  const active = habits.filter((h) => !h.archived);
  const sets = active.map((h) => ({ h, done: new Set(h.done) }));
  const out = new Map<DayKey, DayScore>();
  for (const k of daysBetween(from, to)) {
    let planned = 0;
    let done = 0;
    for (const { h, done: set } of sets) {
      const did = set.has(k);
      if (isScheduled(h, k) && k >= h.createdAt) planned++;
      if (did) done++;
    }
    out.set(k, { planned, done });
  }
  return out;
}

/** 0 = nothing, 1-4 = quartiles of the day's planned work. */
export function level(score: DayScore | undefined): 0 | 1 | 2 | 3 | 4 {
  if (!score || score.done === 0) return 0;
  const ratio = score.planned === 0 ? 1 : score.done / score.planned;
  if (ratio >= 1) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.33) return 2;
  return 1;
}

/**
 * Columns for a contribution-style heatmap: one column per week (Monday first),
 * the last column holds the week of `today`. Days after today are null.
 */
export function heatmapWeeks(today: DayKey, weeks = 53): (DayKey | null)[][] {
  const lastMonday = startOfWeek(today);
  const firstMonday = addDays(lastMonday, -7 * (weeks - 1));
  const cols: (DayKey | null)[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: (DayKey | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const k = addDays(firstMonday, w * 7 + d);
      col.push(diffDays(k, today) >= 0 ? k : null);
    }
    cols.push(col);
  }
  return cols;
}

/** The last 7 days ending today, oldest first. */
export function lastWeek(today: DayKey): DayKey[] {
  return daysBetween(addDays(today, -6), today);
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
