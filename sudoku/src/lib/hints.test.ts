import { describe, expect, it } from 'vitest';
import { PUZZLE, SOLUTION } from '../test/fixtures';
import { findHint } from './hints';
import { CELLS } from './sudoku';

describe('findHint', () => {
  it('points out a wrong digit before anything else', () => {
    const g = PUZZLE.slice();
    g[2] = 1; // correct is 4
    const h = findHint(g, SOLUTION, null)!;
    expect(h).toMatchObject({ kind: 'mistake', cell: 2, value: 4 });
    expect(h.message).toContain('row 1, column 3');
  });

  it('finds a naked single and its value is correct', () => {
    const h = findHint(PUZZLE, SOLUTION, null)!;
    expect(['naked-single', 'hidden-single']).toContain(h.kind);
    expect(h.value).toBe(SOLUTION[h.cell]);
  });

  it('prefers a step near the selected cell', () => {
    // r5c5 (index 40) in the fixture has only 5 left.
    const h = findHint(PUZZLE, SOLUTION, 40)!;
    expect(h.cell).toBe(40);
    expect(h.kind).toBe('naked-single');
    expect(h.value).toBe(5);
  });

  it('falls back to a hidden single when no cell has one option', () => {
    // On an empty-ish board, place one digit per row so 1 must go in a single spot of the last row's box.
    const solution = SOLUTION;
    const g = new Array<number>(CELLS).fill(0);
    // Give all 1s except the one in row 9, plus nothing else: no naked singles exist, but the last 1 is hidden-single.
    solution.forEach((v, i) => {
      if (v === 1 && i < 72) g[i] = 1;
    });
    const h = findHint(g, solution, null)!;
    expect(h.kind).toBe('hidden-single');
    expect(h.value).toBe(1);
    expect(solution[h.cell]).toBe(1);
  });

  it('reveals a cell when no simple step exists, and returns null on a full board', () => {
    const g = new Array<number>(CELLS).fill(0);
    const h = findHint(g, SOLUTION, 10)!;
    expect(h).toMatchObject({ kind: 'reveal', cell: 10, value: SOLUTION[10] });
    expect(findHint(SOLUTION, SOLUTION, null)).toBeNull();
  });
});
