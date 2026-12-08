import { describe, expect, it } from 'vitest';
import { search } from './algorithms';
import { countCells, createGrid, EMPTY, WALL, WEIGHT } from './grid';
import { generateMaze, randomFill, rng } from './maze';

describe('maze and random boards', () => {
  it('rng is deterministic and in [0, 1)', () => {
    const a = rng(42);
    const b = rng(42);
    for (let k = 0; k < 100; k++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('draws the same maze for the same seed and a different one for another seed', () => {
    const g = createGrid(23, 41);
    expect(generateMaze(g, 5).cells).toEqual(generateMaze(g, 5).cells);
    expect(generateMaze(g, 5).cells).not.toEqual(generateMaze(g, 6).cells);
  });

  it.each([1, 2, 3, 4, 5])('maze %i is a perfect maze with a path from start to goal', (seed) => {
    const m = generateMaze(createGrid(23, 41), seed);
    expect(m.cells[m.start]).toBe(EMPTY);
    expect(m.cells[m.goal]).toBe(EMPTY);
    expect(search(m, 'bfs', { diagonal: false }).found).toBe(true);
    // A perfect maze is a tree: rooms + (rooms - 1) corridors are open.
    const rooms = 11 * 20;
    expect(m.cells.length - countCells(m, WALL)).toBe(2 * rooms - 1);
  });

  it('random fill keeps start and goal open and roughly follows the density', () => {
    const g = randomFill(createGrid(35, 61), 9, 0.3, 0.1);
    expect(g.cells[g.start]).toBe(EMPTY);
    expect(g.cells[g.goal]).toBe(EMPTY);
    const walls = countCells(g, WALL) / g.cells.length;
    const heavy = countCells(g, WEIGHT) / g.cells.length;
    expect(walls).toBeGreaterThan(0.25);
    expect(walls).toBeLessThan(0.35);
    expect(heavy).toBeGreaterThan(0.06);
    expect(heavy).toBeLessThan(0.14);
  });
});
