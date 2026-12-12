import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, useHabits } from './store';

const draft = { name: '  Drink water ', emoji: '💧', color: 'sky' as const, days: [3, 1, 1] };

describe('habit store', () => {
  beforeEach(() => useHabits.setState({ habits: [], removed: null }));

  it('adds a cleaned habit and persists it', () => {
    const id = useHabits.getState().add(draft, '2026-12-12');
    const h = useHabits.getState().habits[0]!;
    expect(h).toMatchObject({ id, name: 'Drink water', days: [1, 3], createdAt: '2026-12-12', done: [] });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).state.habits[0].name).toBe('Drink water');
  });

  it('toggles, archives and reorders', () => {
    const s = useHabits.getState();
    const a = s.add(draft, '2026-12-12');
    const b = s.add({ ...draft, name: 'Walk' }, '2026-12-12');
    s.toggle(a, '2026-12-12');
    s.toggle(a, '2026-12-11');
    expect(useHabits.getState().habits[0]!.done).toEqual(['2026-12-11', '2026-12-12']);
    s.toggle(a, '2026-12-12');
    expect(useHabits.getState().habits[0]!.done).toEqual(['2026-12-11']);
    s.setArchived(b, true);
    expect(useHabits.getState().habits[1]!.archived).toBe(true);
    s.move(b, -1);
    expect(useHabits.getState().habits.map((h) => h.id)).toEqual([b, a]);
    s.move(b, -1); // already first
    expect(useHabits.getState().habits.map((h) => h.id)).toEqual([b, a]);
  });

  it('restores a deleted habit in its old place', () => {
    const s = useHabits.getState();
    const ids = ['A', 'B', 'C'].map((n) => s.add({ ...draft, name: n }, '2026-12-12'));
    s.remove(ids[1]!);
    expect(useHabits.getState().habits.map((h) => h.name)).toEqual(['A', 'C']);
    s.undoRemove();
    expect(useHabits.getState().habits.map((h) => h.name)).toEqual(['A', 'B', 'C']);
    expect(useHabits.getState().removed).toBeNull();
  });
});
