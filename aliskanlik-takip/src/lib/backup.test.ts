import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from './backup';
import { sampleHabits } from './sample';

describe('backup', () => {
  it('round-trips habits', () => {
    const habits = sampleHabits('2026-12-12');
    const result = parseBackup(JSON.stringify(makeBackup(habits)));
    expect(result).toEqual({ ok: true, habits });
  });

  it('rejects broken JSON and foreign files', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: 'This file is not valid JSON.' });
    expect(parseBackup('{"hello":1}')).toEqual({ ok: false, error: 'This is not a Steady backup file.' });
  });

  it('points at the broken field', () => {
    const bad = { app: 'steady', version: 1, habits: [{ id: 'x', name: 'Run', days: [1], createdAt: '2026-02-30' }] };
    const r = parseBackup(JSON.stringify(bad));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/habits\.0\.createdAt/);
  });

  it('fills defaults, removes duplicates and sorts', () => {
    const file = {
      app: 'steady',
      version: 1,
      habits: [
        { id: 'x', name: 'Run', days: [5, 1, 1], createdAt: '2026-12-01', done: ['2026-12-05', '2026-12-02', '2026-12-05'] },
        { id: 'x', name: 'Copy', days: [1], createdAt: '2026-12-01' },
      ],
    };
    const r = parseBackup(JSON.stringify(file));
    expect(r.ok && r.habits).toEqual([
      { id: 'x', name: 'Run', emoji: '✅', color: 'emerald', days: [1, 5], createdAt: '2026-12-01', archived: false, done: ['2026-12-02', '2026-12-05'] },
    ]);
  });
});

describe('sampleHabits', () => {
  it('is deterministic and never in the future', () => {
    const a = sampleHabits('2026-12-12');
    expect(sampleHabits('2026-12-12')).toEqual(a);
    for (const h of a) expect(h.done.every((d) => d < '2026-12-12')).toBe(true);
  });
});
