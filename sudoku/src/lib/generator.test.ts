import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, fullGrid, generate } from './generator';
import { mulberry32 } from './random';
import { countSolutions, solveWithSingles } from './solver';
import { countClues, isComplete } from './sudoku';

describe('generator', () => {
  it('builds a valid full grid', () => {
    expect(isComplete(fullGrid(mulberry32(1)))).toBe(true);
  });

  it('is deterministic for a seed', () => {
    expect(generate('medium', 4242)).toEqual(generate('medium', 4242));
    expect(generate('medium', 4242).puzzle).not.toEqual(generate('medium', 4243).puzzle);
  });

  it.each(DIFFICULTIES)('%s puzzles have exactly one solution that matches', (d) => {
    for (const seed of [11, 22]) {
      const p = generate(d, seed);
      expect(countSolutions(p.puzzle)).toBe(1);
      expect(isComplete(p.solution)).toBe(true);
      p.puzzle.forEach((v, i) => v && expect(p.solution[i]).toBe(v));
    }
  });

  it('gets harder: fewer clues, and easy/medium need only singles', () => {
    const clues = DIFFICULTIES.map((d) => countClues(generate(d, 7).puzzle));
    expect(clues[0]).toBeGreaterThan(clues[3]!);
    expect(clues[0]).toBeGreaterThanOrEqual(40);
    expect(solveWithSingles(generate('easy', 7).puzzle).solved).toBe(true);
    expect(solveWithSingles(generate('medium', 7).puzzle).solved).toBe(true);
    for (const seed of [7, 8, 9]) expect(solveWithSingles(generate('hard', seed).puzzle).solved).toBe(false);
    for (const seed of [7, 8, 9]) expect(solveWithSingles(generate('expert', seed).puzzle).solved).toBe(false);
  });
});
