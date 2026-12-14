import { describe, expect, it } from 'vitest';
import {
  addShape,
  clearBoard,
  createHistory,
  execute,
  historyReducer,
  moveShapes,
  redo,
  removeShapes,
  replaceBoard,
  undo,
  updateShapes,
} from './history';
import type { Shape } from './shapes';

const mk = (id: string, x = 0): Shape => ({ id, kind: 'line', color: 'ink', width: 2, a: { x, y: 0 }, b: { x: x + 10, y: 0 } });
const ids = (h: { shapes: Shape[] }) => h.shapes.map((s) => s.id);

describe('command history', () => {
  it('applies, undoes and redoes commands in order', () => {
    let h = createHistory();
    h = execute(h, addShape(mk('a')));
    h = execute(h, addShape(mk('b')));
    expect(ids(h)).toEqual(['a', 'b']);
    h = undo(h);
    expect(ids(h)).toEqual(['a']);
    expect(h.future).toHaveLength(1);
    h = redo(h);
    expect(ids(h)).toEqual(['a', 'b']);
    expect(h.future).toHaveLength(0);
  });

  it('drops the redo stack when a new command runs', () => {
    let h = execute(createHistory(), addShape(mk('a')));
    h = undo(h);
    h = execute(h, addShape(mk('c')));
    expect(h.future).toHaveLength(0);
    expect(redo(h)).toBe(h);
  });

  it('does nothing when there is nothing to undo or redo', () => {
    const h = createHistory([mk('x')]);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('caps the history length', () => {
    let h = createHistory();
    for (let i = 0; i < 8; i++) h = execute(h, addShape(mk(`s${i}`)), 5);
    expect(h.past).toHaveLength(5);
    expect(h.shapes).toHaveLength(8);
  });

  it('restores erased shapes at their original stacking positions', () => {
    let h = createHistory([mk('a'), mk('b'), mk('c'), mk('d')]);
    h = execute(h, removeShapes(h.shapes, new Set(['a', 'c'])));
    expect(ids(h)).toEqual(['b', 'd']);
    h = undo(h);
    expect(ids(h)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('moves shapes and moves them back', () => {
    let h = createHistory([mk('a'), mk('b', 50)]);
    h = execute(h, moveShapes(new Set(['a']), 5, 7));
    expect(h.shapes[0]).toMatchObject({ a: { x: 5, y: 7 } });
    expect(h.shapes[1]).toMatchObject({ a: { x: 50, y: 0 } });
    h = undo(h);
    expect(h.shapes[0]).toMatchObject({ a: { x: 0, y: 0 } });
  });

  it('restyles shapes reversibly', () => {
    const a = mk('a');
    let h = createHistory([a]);
    h = execute(h, updateShapes([a], [{ ...a, color: 'red' }]));
    expect(h.shapes[0]!.color).toBe('red');
    expect(undo(h).shapes[0]!.color).toBe('ink');
  });

  it('clears and imports as single undoable steps', () => {
    let h = createHistory([mk('a'), mk('b')]);
    h = execute(h, clearBoard(h.shapes));
    expect(h.shapes).toEqual([]);
    h = undo(h);
    expect(ids(h)).toEqual(['a', 'b']);
    h = execute(h, replaceBoard(h.shapes, [mk('z')]));
    expect(ids(h)).toEqual(['z']);
    expect(ids(undo(h))).toEqual(['a', 'b']);
  });

  it('works as a React reducer', () => {
    let h = historyReducer(createHistory(), { type: 'execute', cmd: addShape(mk('a')) });
    h = historyReducer(h, { type: 'undo' });
    expect(h.shapes).toEqual([]);
    h = historyReducer(h, { type: 'redo' });
    expect(ids(h)).toEqual(['a']);
  });
});
