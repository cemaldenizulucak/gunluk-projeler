import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toggleDay, newId, type Habit, type HabitColor } from './lib/habits';
import type { DayKey } from './lib/dates';

export interface HabitDraft {
  name: string;
  emoji: string;
  color: HabitColor;
  days: number[];
}

interface Removed {
  habit: Habit;
  index: number;
}

interface HabitState {
  habits: Habit[];
  /** Last deleted habit, kept in memory only so it can be restored with Undo. */
  removed: Removed | null;
  add: (draft: HabitDraft, today: DayKey) => string;
  update: (id: string, draft: HabitDraft) => void;
  toggle: (id: string, day: DayKey) => void;
  setArchived: (id: string, archived: boolean) => void;
  remove: (id: string) => void;
  undoRemove: () => void;
  move: (id: string, delta: -1 | 1) => void;
  replaceAll: (habits: Habit[]) => void;
}

export const STORAGE_KEY = 'steady:habits';

export const useHabits = create<HabitState>()(
  persist(
    (set) => ({
      habits: [],
      removed: null,
      add: (draft, today) => {
        const id = newId();
        const habit: Habit = { id, ...clean(draft), createdAt: today, archived: false, done: [] };
        set((s) => ({ habits: [...s.habits, habit] }));
        return id;
      },
      update: (id, draft) =>
        set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...clean(draft) } : h)) })),
      toggle: (id, day) =>
        set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, done: toggleDay(h.done, day) } : h)) })),
      setArchived: (id, archived) =>
        set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, archived } : h)) })),
      remove: (id) =>
        set((s) => {
          const index = s.habits.findIndex((h) => h.id === id);
          if (index < 0) return s;
          return { habits: s.habits.filter((h) => h.id !== id), removed: { habit: s.habits[index]!, index } };
        }),
      undoRemove: () =>
        set((s) => {
          if (!s.removed) return s;
          const habits = [...s.habits];
          habits.splice(Math.min(s.removed.index, habits.length), 0, s.removed.habit);
          return { habits, removed: null };
        }),
      move: (id, delta) =>
        set((s) => {
          const i = s.habits.findIndex((h) => h.id === id);
          const j = i + delta;
          if (i < 0 || j < 0 || j >= s.habits.length) return s;
          const habits = [...s.habits];
          [habits[i], habits[j]] = [habits[j]!, habits[i]!];
          return { habits };
        }),
      replaceAll: (habits) => set({ habits, removed: null }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ habits: s.habits }),
    },
  ),
);

function clean(draft: HabitDraft): HabitDraft {
  return {
    name: draft.name.trim().slice(0, 60),
    emoji: draft.emoji.trim() || '✅',
    color: draft.color,
    days: [...new Set(draft.days)].sort(),
  };
}
