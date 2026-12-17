import { Priority, View } from './types';

export type ShortcutAction =
  | { type: 'focusAdd' }
  | { type: 'focusSearch' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'toggle' }
  | { type: 'edit' }
  | { type: 'delete' }
  | { type: 'priority'; priority: Priority }
  | { type: 'dueToday' }
  | { type: 'dueTomorrow' }
  | { type: 'view'; view: View }
  | { type: 'undo' }
  | { type: 'help' };

/** The parts of a KeyboardEvent the keymap needs; easy to build in tests. */
export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  /** true when focus is in a text field, where single-letter shortcuts must not fire. */
  typing?: boolean;
}

export const SHORTCUT_HELP: readonly { keys: string[]; label: string }[] = [
  { keys: ['N'], label: 'New task (quick add)' },
  { keys: ['/'], label: 'Search' },
  { keys: ['J', '↓'], label: 'Next task' },
  { keys: ['K', '↑'], label: 'Previous task' },
  { keys: ['Home', 'End'], label: 'First / last task' },
  { keys: ['X', 'Space'], label: 'Complete / reopen' },
  { keys: ['E', 'Enter'], label: 'Edit task' },
  { keys: ['Del'], label: 'Delete task' },
  { keys: ['1', '2', '3', '0'], label: 'Priority high / medium / low / none' },
  { keys: ['T', 'M'], label: 'Due today / tomorrow' },
  { keys: ['G', 'then I T U O D'], label: 'Go to All / Today / Upcoming / Overdue / Done' },
  { keys: ['Z', 'Ctrl+Z'], label: 'Undo last change' },
  { keys: ['?'], label: 'Show this help' },
];

const SIMPLE: Record<string, ShortcutAction> = {
  n: { type: 'focusAdd' },
  '/': { type: 'focusSearch' },
  j: { type: 'next' },
  ArrowDown: { type: 'next' },
  k: { type: 'prev' },
  ArrowUp: { type: 'prev' },
  Home: { type: 'first' },
  End: { type: 'last' },
  x: { type: 'toggle' },
  ' ': { type: 'toggle' },
  e: { type: 'edit' },
  Enter: { type: 'edit' },
  Delete: { type: 'delete' },
  '1': { type: 'priority', priority: 'high' },
  '2': { type: 'priority', priority: 'medium' },
  '3': { type: 'priority', priority: 'low' },
  '0': { type: 'priority', priority: 'none' },
  t: { type: 'dueToday' },
  m: { type: 'dueTomorrow' },
  z: { type: 'undo' },
  '?': { type: 'help' },
};

const GO: Record<string, View> = { i: 'inbox', a: 'inbox', t: 'today', u: 'upcoming', o: 'overdue', d: 'done' };

/**
 * Small state machine for the keymap. `g` starts a two-key "go to" chord (like g then t),
 * every other key maps straight to an action. Returns null when the key is not a shortcut.
 */
export class Keymap {
  private pendingG = false;

  resolve(e: KeyLike): ShortcutAction | null {
    if (e.typing) return null;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') return { type: 'undo' };
    if (mod || e.altKey) return null;

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.pendingG) {
      this.pendingG = false;
      const view = GO[key];
      return view ? { type: 'view', view } : null;
    }
    if (key === 'g') {
      this.pendingG = true;
      return null;
    }
    return SIMPLE[e.key === '?' ? '?' : key] ?? null;
  }
}
