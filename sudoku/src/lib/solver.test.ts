import { describe, expect, it } from 'vitest';
import { PUZZLE, SOLUTION } from '../test/fixtures';
import { countSolutions, solve, solveWithSingles } from './solver';
import { emptyGrid, isComplete, parseGrid } from './sudoku';

describe('backtracking solver', () => {
  it('solves a classic puzzle and keeps the clues', () => {
    const r = solve(PUZZLE);
    expect(r.solution).toEqual(SOLUTION);
    expect(r.steps).toBeGreaterThan(0);
    PUZZLE.forEach((v, i) => v && expect(r.solution![i]).toBe(v));
  });

  it('solves a hard puzzle that needs guessing', () => {
    // A famously hard 17-clue-style puzzle.
    const hard = parseGrid('8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..')!;
    const r = solve(hard, { limit: 2 });
    expect(r.count).toBe(1);
    expect(isComplete(r.solution!)).toBe(true);
    expect(solveWithSingles(hard).solved).toBe(false);
  });

  it('reports no solution for a contradictory grid', () => {
    const g = PUZZLE.slice();
    g[2] = 5; // duplicate 5 in row 1
    expect(solve(g).solution).toBeNull();
    expect(countSolutions(g)).toBe(0);
  });

  it('reports no solution when a cell has no candidates', () => {
    const g = emptyGrid();
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((n, k) => (g[k + 1] = n)); // row 1: _12345678
    g[9 * 4] = 9; // 9 below in column 1 blocks the only spot
    expect(countSolutions(g)).toBe(0);
  });

  it('tells unique from multiple solutions', () => {
    expect(countSolutions(PUZZLE)).toBe(1);
    expect(countSolutions(emptyGrid())).toBe(2);
  });

  it('stops at maxSteps instead of running forever', () => {
    const r = solve(emptyGrid(), { limit: 1000, maxSteps: 50 });
    expect(r.aborted).toBe(true);
  });
});

describe('singles solver', () => {
  it('solves an easy puzzle with no guessing', () => {
    const r = solveWithSingles(PUZZLE);
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(SOLUTION);
  });
});
