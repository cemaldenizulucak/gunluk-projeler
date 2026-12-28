import { createStore } from 'zustand';
import type { Diff, Options } from '../engine/diff';
import type { Choice, Choices } from '../engine/merge';
import type { Layout } from '../engine/rows';
import type { Doc } from '../engine/text';

export type Side = 'old' | 'new';
export type Page = 'texts' | 'compare' | 'result';

export interface Saved {
  old: Doc;
  new: Doc;
  options: Options;
  choices: Choices;
}

export interface State extends Saved {
  page: Page;
  /** Null means: side by side when the window is wide enough. */
  layout: Layout | null;
  fold: boolean;
  /** The last finished comparison. It is out of date while `comparing` is true. */
  diff: Diff | null;
  comparing: boolean;
  /** Selected hunk, or -1. */
  active: number;
  past: Choices[];
  future: Choices[];
  message: string | null;

  setPage(page: Page): void;
  setLayout(layout: Layout): void;
  setFold(fold: boolean): void;
  setOptions(options: Partial<Options>): void;
  setDoc(side: Side, doc: Doc): void;
  setDocs(before: Doc, after: Doc): void;
  swap(): void;
  finish(diff: Diff): void;
  setActive(hunk: number): void;
  /** Sets the choice for hunks. Null takes a choice back. */
  choose(keys: string[], choice: Choice | null): void;
  undo(): void;
  redo(): void;
  say(message: string | null): void;
}

export type AppStore = ReturnType<typeof createAppStore>;

const FRESH = { choices: {}, past: [], future: [], active: -1, comparing: true } satisfies Partial<State>;

export const createAppStore = (saved: Saved) =>
  createStore<State>()((set) => ({
    ...saved,
    page: 'compare',
    layout: null,
    fold: true,
    diff: null,
    comparing: true,
    active: -1,
    past: [],
    future: [],
    message: null,

    setPage: (page) => set({ page }),
    setLayout: (layout) => set({ layout }),
    setFold: (fold) => set({ fold }),
    setOptions: (options) => set((s) => ({ options: { ...s.options, ...options }, active: -1, comparing: true })),
    // Choices belong to one pair of texts, so a new text starts without any.
    setDoc: (side, doc) => set({ ...FRESH, [side]: doc }),
    setDocs: (before, after) => set({ ...FRESH, old: before, new: after }),
    swap: () => set((s) => ({ ...FRESH, old: s.new, new: s.old })),
    finish: (diff) => set({ diff, comparing: false }),
    setActive: (active) => set({ active }),
    choose: (keys, choice) =>
      set((s) => {
        const choices: Record<string, Choice> = { ...s.choices };
        for (const key of keys) {
          if (choice) choices[key] = choice;
          else delete choices[key];
        }
        return { choices, past: [...s.past, s.choices], future: [] };
      }),
    undo: () =>
      set((s) => {
        const previous = s.past.at(-1);
        return previous ? { choices: previous, past: s.past.slice(0, -1), future: [s.choices, ...s.future] } : s;
      }),
    redo: () =>
      set((s) => {
        const [next, ...future] = s.future;
        return next ? { choices: next, past: [...s.past, s.choices], future } : s;
      }),
    say: (message) => set({ message }),
  }));
