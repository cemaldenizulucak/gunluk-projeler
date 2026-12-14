import { describe, expect, it } from 'vitest';
import { loadSaved, parseBoard, save, serialize, STORAGE_KEY } from './storage';
import type { Shape } from './shapes';

const shapes: Shape[] = [
  { id: 'a', kind: 'pen', color: 'blue', width: 4, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] },
  { id: 'b', kind: 'arrow', color: 'red', width: 2, a: { x: 0, y: 0 }, b: { x: 9, y: 9 } },
  { id: 'c', kind: 'ellipse', color: 'ink', width: 8, a: { x: 0, y: 0 }, b: { x: 9, y: 9 }, fill: true },
];

describe('storage', () => {
  it('round-trips a board through JSON', () => {
    expect(parseBoard(serialize(shapes))).toEqual({ ok: true, shapes });
  });

  it('rejects broken or foreign files with a readable message', () => {
    expect(parseBoard('{nope')).toEqual({ ok: false, error: 'This file is not valid JSON.' });
    expect(parseBoard('{"shapes": []}')).toMatchObject({ ok: false, error: 'This file is not an Inkboard board.' });
    const bad = JSON.stringify({ app: 'inkboard', version: 1, shapes: [{ ...shapes[1], width: 3 }] });
    expect(parseBoard(bad).ok).toBe(false);
    const dupes = JSON.stringify({ app: 'inkboard', version: 1, shapes: [shapes[0], shapes[0]] });
    expect(parseBoard(dupes)).toMatchObject({ ok: false, error: 'The board contains duplicate shapes.' });
  });

  it('saves to and loads from localStorage', () => {
    expect(save(shapes)).toBe(true);
    expect(loadSaved()).toEqual(shapes);
  });

  it('starts empty when saved data is corrupt or storage fails', () => {
    localStorage.setItem(STORAGE_KEY, 'garbage');
    expect(loadSaved()).toEqual([]);
    const failing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } } as unknown as Storage;
    expect(loadSaved(failing)).toEqual([]);
    expect(save(shapes, failing)).toBe(false);
  });
});
