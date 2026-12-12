import { addDays, daysBetween, type DayKey } from './dates';
import { isScheduled, type Habit, EVERY_DAY, WEEKDAYS } from './habits';

/** Deterministic pseudo-random numbers so the demo looks the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function history(habit: Omit<Habit, 'done'>, today: DayKey, chance: number, seed: number): DayKey[] {
  const r = rng(seed);
  const out: DayKey[] = [];
  for (const k of daysBetween(habit.createdAt, addDays(today, -1))) {
    if (isScheduled(habit, k) && r() < chance) out.push(k);
  }
  // A clean recent run so streaks are visible in the demo.
  for (let i = 1; i <= 6; i++) {
    const k = addDays(today, -i);
    if (k >= habit.createdAt && isScheduled(habit, k) && !out.includes(k)) out.push(k);
  }
  return out.sort();
}

export function sampleHabits(today: DayKey): Habit[] {
  const base = [
    { id: 'sample-read', name: 'Read 20 pages', emoji: '📚', color: 'violet', days: EVERY_DAY, age: 300, chance: 0.78 },
    { id: 'sample-walk', name: 'Walk 8,000 steps', emoji: '🚶', color: 'emerald', days: EVERY_DAY, age: 200, chance: 0.66 },
    { id: 'sample-code', name: 'Code for 1 hour', emoji: '💻', color: 'sky', days: WEEKDAYS, age: 360, chance: 0.85 },
    { id: 'sample-gym', name: 'Strength training', emoji: '🏋️', color: 'amber', days: [1, 3, 5], age: 120, chance: 0.7 },
  ] as const;
  return base.map((b, i) => {
    const h: Omit<Habit, 'done'> = {
      id: b.id,
      name: b.name,
      emoji: b.emoji,
      color: b.color,
      days: [...b.days],
      createdAt: addDays(today, -b.age),
      archived: false,
    };
    return { ...h, done: history(h, today, b.chance, 7 + i * 31) };
  });
}
