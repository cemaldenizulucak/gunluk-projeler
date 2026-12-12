import { describe, expect, it } from 'vitest';
import {
  bestStreak,
  completionRate,
  currentStreak,
  dayScores,
  describeDays,
  dueOn,
  EVERY_DAY,
  heatmapWeeks,
  lastWeek,
  level,
  toggleDay,
  WEEKDAYS,
  type Habit,
} from './habits';

// 2026-12-12 is a Saturday.
const TODAY = '2026-12-12';

function habit(over: Partial<Habit> = {}): Habit {
  return { id: 'h', name: 'Read', emoji: '📚', color: 'violet', days: EVERY_DAY, createdAt: '2026-11-01', archived: false, done: [], ...over };
}

describe('toggleDay', () => {
  it('adds in order and removes', () => {
    expect(toggleDay(['2026-12-01', '2026-12-03'], '2026-12-02')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(toggleDay(['2026-12-01', '2026-12-02'], '2026-12-01')).toEqual(['2026-12-02']);
  });
});

describe('describeDays', () => {
  it('names common schedules', () => {
    expect(describeDays(EVERY_DAY)).toBe('Every day');
    expect(describeDays([5, 4, 3, 2, 1])).toBe('Weekdays');
    expect(describeDays([6, 0])).toBe('Weekends');
    expect(describeDays([0, 1, 3])).toBe('Mon, Wed, Sun');
  });
});

describe('currentStreak', () => {
  it('counts consecutive done days ending today', () => {
    expect(currentStreak(habit({ done: ['2026-12-10', '2026-12-11', '2026-12-12'] }), TODAY)).toBe(3);
  });

  it('does not reset while today is still open', () => {
    expect(currentStreak(habit({ done: ['2026-12-10', '2026-12-11'] }), TODAY)).toBe(2);
  });

  it('breaks on a missed planned day', () => {
    expect(currentStreak(habit({ done: ['2026-12-09', '2026-12-11', '2026-12-12'] }), TODAY)).toBe(2);
    expect(currentStreak(habit({ done: ['2026-12-09', '2026-12-10'] }), TODAY)).toBe(0);
  });

  it('skips days off for a weekday habit', () => {
    // Fri 11 done, Mon 7 – Thu 10 done, weekend before (5-6) off, Fri 4 done.
    const h = habit({ days: WEEKDAYS, done: ['2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'] });
    expect(currentStreak(h, TODAY)).toBe(6); // Saturday today is a day off
    expect(currentStreak(h, '2026-12-14')).toBe(6); // Monday morning, Sunday off
  });

  it('counts a bonus check-in on a day off', () => {
    const h = habit({ days: WEEKDAYS, done: ['2026-12-11', '2026-12-12'] });
    expect(currentStreak(h, TODAY)).toBe(2);
  });

  it('is 0 with no history', () => {
    expect(currentStreak(habit(), TODAY)).toBe(0);
  });
});

describe('bestStreak', () => {
  it('finds the longest run', () => {
    const h = habit({ done: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-10', '2026-11-11', '2026-12-12'] });
    expect(bestStreak(h, TODAY)).toBe(4);
  });

  it('respects the schedule', () => {
    const h = habit({ days: [1, 3, 5], done: ['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07'] });
    expect(bestStreak(h, TODAY)).toBe(4);
  });
});

describe('completionRate', () => {
  it('only looks at planned days since the habit was created', () => {
    // Created Thu 10th: Thu + Fri planned, both done; Saturday today still open.
    const h = habit({ createdAt: '2026-12-10', done: ['2026-12-10', '2026-12-11'] });
    expect(completionRate(h, TODAY)).toBe(1);
  });

  it('counts misses', () => {
    const h = habit({ createdAt: '2026-12-09', done: ['2026-12-09', '2026-12-11'] });
    expect(completionRate(h, TODAY)).toBeCloseTo(2 / 3);
  });

  it('is null before anything was planned', () => {
    expect(completionRate(habit({ createdAt: TODAY }), TODAY)).toBeNull();
    expect(completionRate(habit({ createdAt: TODAY, days: [1] }), TODAY)).toBeNull();
  });

  it('limits itself to the window', () => {
    const h = habit({ createdAt: '2025-01-01', done: [] });
    expect(completionRate(h, TODAY, 7)).toBe(0);
  });
});

describe('due and scores', () => {
  const read = habit({ id: 'a', done: ['2026-12-12'] });
  const gym = habit({ id: 'b', days: [1, 3, 5] });
  const old = habit({ id: 'c', archived: true, done: ['2026-12-12'] });

  it('lists active habits planned for a day', () => {
    expect(dueOn([read, gym, old], TODAY).map((h) => h.id)).toEqual(['a']);
    expect(dueOn([read, gym, old], '2026-12-11').map((h) => h.id)).toEqual(['a', 'b']);
  });

  it('scores days and maps them to levels', () => {
    const s = dayScores([read, gym, old], '2026-12-11', TODAY);
    expect(s.get('2026-12-11')).toEqual({ planned: 2, done: 0 });
    expect(s.get(TODAY)).toEqual({ planned: 1, done: 1 });
    expect(level(s.get(TODAY))).toBe(4);
    expect(level({ planned: 4, done: 1 })).toBe(1);
    expect(level({ planned: 4, done: 2 })).toBe(2);
    expect(level({ planned: 3, done: 2 })).toBe(3);
    expect(level({ planned: 0, done: 1 })).toBe(4);
    expect(level(undefined)).toBe(0);
  });
});

describe('heatmapWeeks', () => {
  it('returns Monday-first columns ending with the current week', () => {
    const cols = heatmapWeeks(TODAY, 3);
    expect(cols).toHaveLength(3);
    expect(cols[0]![0]).toBe('2026-11-23');
    expect(cols[2]).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', null]);
  });

  it('lists the last 7 days', () => {
    expect(lastWeek(TODAY)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  });
});
