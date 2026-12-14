/**
 * Undo/redo with the command pattern. Every change to the board is a Command
 * that knows how to apply itself and how to revert itself. The history keeps
 * applied commands in `past` and undone ones in `future`; a new command clears `future`.
 */
import { translate, type Shape } from './shapes';

export interface Command {
  label: string;
  apply(shapes: readonly Shape[]): Shape[];
  revert(shapes: readonly Shape[]): Shape[];
}

export function addShape(shape: Shape): Command {
  return {
    label: 'Draw',
    apply: (shapes) => [...shapes, shape],
    revert: (shapes) => shapes.filter((s) => s.id !== shape.id),
  };
}

/** Removes shapes and remembers their stacking positions so undo puts them back in the same order. */
export function removeShapes(all: readonly Shape[], ids: ReadonlySet<string>, label = 'Erase'): Command {
  const removed = all.map((s, index) => ({ s, index })).filter(({ s }) => ids.has(s.id));
  return {
    label,
    apply: (shapes) => shapes.filter((s) => !ids.has(s.id)),
    revert: (shapes) => {
      const out = [...shapes];
      for (const { s, index } of removed) out.splice(Math.min(index, out.length), 0, s);
      return out;
    },
  };
}

export function moveShapes(ids: ReadonlySet<string>, dx: number, dy: number): Command {
  const shift = (shapes: readonly Shape[], sx: number, sy: number) =>
    shapes.map((s) => (ids.has(s.id) ? translate(s, sx, sy) : s));
  return {
    label: 'Move',
    apply: (shapes) => shift(shapes, dx, dy),
    revert: (shapes) => shift(shapes, -dx, -dy),
  };
}

/** Replaces shapes by id (e.g. a colour change) and keeps the old versions for undo. */
export function updateShapes(before: readonly Shape[], after: readonly Shape[], label = 'Restyle'): Command {
  const swap = (shapes: readonly Shape[], from: readonly Shape[]) => {
    const byId = new Map(from.map((s) => [s.id, s]));
    return shapes.map((s) => byId.get(s.id) ?? s);
  };
  return {
    label,
    apply: (shapes) => swap(shapes, after),
    revert: (shapes) => swap(shapes, before),
  };
}

export function clearBoard(all: readonly Shape[]): Command {
  const snapshot = [...all];
  return { label: 'Clear', apply: () => [], revert: () => [...snapshot] };
}

/** Replaces the whole board (JSON import) in one undoable step. */
export function replaceBoard(all: readonly Shape[], next: readonly Shape[]): Command {
  const before = [...all];
  const after = [...next];
  return { label: 'Import', apply: () => [...after], revert: () => [...before] };
}

export interface History {
  shapes: Shape[];
  past: Command[];
  future: Command[];
}

export const HISTORY_LIMIT = 100;

export function createHistory(shapes: Shape[] = []): History {
  return { shapes, past: [], future: [] };
}

export function execute(h: History, cmd: Command, limit = HISTORY_LIMIT): History {
  const past = [...h.past, cmd];
  return { shapes: cmd.apply(h.shapes), past: past.length > limit ? past.slice(past.length - limit) : past, future: [] };
}

export function undo(h: History): History {
  const cmd = h.past[h.past.length - 1];
  if (!cmd) return h;
  return { shapes: cmd.revert(h.shapes), past: h.past.slice(0, -1), future: [cmd, ...h.future] };
}

export function redo(h: History): History {
  const [cmd, ...rest] = h.future;
  if (!cmd) return h;
  return { shapes: cmd.apply(h.shapes), past: [...h.past, cmd], future: rest };
}

export type HistoryAction = { type: 'execute'; cmd: Command } | { type: 'undo' } | { type: 'redo' };

export function historyReducer(h: History, action: HistoryAction): History {
  switch (action.type) {
    case 'execute':
      return execute(h, action.cmd);
    case 'undo':
      return undo(h);
    case 'redo':
      return redo(h);
  }
}
