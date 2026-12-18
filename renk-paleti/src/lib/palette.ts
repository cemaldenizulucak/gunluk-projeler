import { normalizeHex } from './color';
import type { Slot } from './generate';

export const MIN_COLORS = 2;
export const MAX_COLORS = 8;
const HISTORY_LIMIT = 50;

export interface PaletteState {
  slots: Slot[];
  past: Slot[][];
  future: Slot[][];
}

export type PaletteAction =
  | { type: 'replace'; slots: Slot[] }
  | { type: 'setHex'; index: number; hex: string }
  | { type: 'toggleLock'; index: number }
  | { type: 'add'; hex: string }
  | { type: 'remove'; index: number }
  | { type: 'move'; index: number; to: number }
  | { type: 'undo' }
  | { type: 'redo' };

export function createState(slots: Slot[]): PaletteState {
  return { slots, past: [], future: [] };
}

const same = (a: Slot[], b: Slot[]) => a.length === b.length && a.every((s, i) => s.hex === b[i]!.hex && s.locked === b[i]!.locked);

/** Records the current palette in history, then applies `next`. No-op changes add nothing. */
function commit(state: PaletteState, next: Slot[]): PaletteState {
  if (same(state.slots, next)) return state;
  return { slots: next, past: [...state.past, state.slots].slice(-HISTORY_LIMIT), future: [] };
}

/** Pure reducer: every palette edit goes through here, which makes undo/redo free. */
export function paletteReducer(state: PaletteState, action: PaletteAction): PaletteState {
  const { slots } = state;
  switch (action.type) {
    case 'replace':
      return commit(state, action.slots);
    case 'setHex': {
      const hex = normalizeHex(action.hex);
      if (!hex || !slots[action.index]) return state;
      return commit(state, slots.map((s, i) => (i === action.index ? { ...s, hex } : s)));
    }
    case 'toggleLock':
      // Locking is a view toggle, not an edit: it is not worth an undo step.
      if (!slots[action.index]) return state;
      return { ...state, slots: slots.map((s, i) => (i === action.index ? { ...s, locked: !s.locked } : s)) };
    case 'add': {
      const hex = normalizeHex(action.hex);
      if (!hex || slots.length >= MAX_COLORS) return state;
      return commit(state, [...slots, { hex, locked: false }]);
    }
    case 'remove':
      if (slots.length <= MIN_COLORS || !slots[action.index]) return state;
      return commit(state, slots.filter((_, i) => i !== action.index));
    case 'move': {
      const { index, to } = action;
      if (to < 0 || to >= slots.length || !slots[index] || index === to) return state;
      const next = [...slots];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item!);
      return commit(state, next);
    }
    case 'undo': {
      const prev = state.past.at(-1);
      if (!prev) return state;
      return { slots: prev, past: state.past.slice(0, -1), future: [slots, ...state.future] };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { slots: next, past: [...state.past, slots], future: rest };
    }
  }
}
