import { describe, expect, it } from 'vitest';
import { fromAscii } from '../test/helpers';
import { clearCells, countCells, createGrid, moveEndpoint, neighbors, remapIndex, setCell, stepCost, toIndex, WALL, WEIGHT, WEIGHT_COST } from './grid';

describe('grid', () => {
  it('creates an empty grid with start and goal on the middle row', () => {
    const g = createGrid(15, 25);
    expect(g.cells).toHaveLength(375);
    expect(countCells(g, WALL)).toBe(0);
    expect(Math.floor(g.start / 25)).toBe(7);
    expect(Math.floor(g.goal / 25)).toBe(7);
    expect(g.start).toBeLessThan(g.goal);
  });

  it('never paints over start or goal and returns the same object when nothing changes', () => {
    const g = createGrid(5, 5);
    expect(setCell(g, g.start, WALL)).toBe(g);
    expect(setCell(g, g.goal, WALL)).toBe(g);
    const painted = setCell(g, 0, WALL);
    expect(painted).not.toBe(g);
    expect(g.cells[0]).toBe(0); // original untouched (immutable update)
    expect(setCell(painted, 0, WALL)).toBe(painted);
  });

  it('moves an endpoint onto a wall by clearing it, but not onto the other endpoint', () => {
    const g = setCell(createGrid(5, 5), 0, WALL);
    const moved = moveEndpoint(g, 'start', 0);
    expect(moved.start).toBe(0);
    expect(moved.cells[0]).toBe(0);
    expect(moveEndpoint(g, 'start', g.goal)).toBe(g);
  });

  it('lists 4 or 8 neighbours and refuses to cut wall corners', () => {
    const g = fromAscii(['...', '.S.', '...']);
    expect(neighbors(g, g.start, false)).toHaveLength(4);
    expect(neighbors(g, g.start, true)).toHaveLength(8);
    const blocked = fromAscii(['.#.', '#S.', '...']);
    const n = neighbors(blocked, blocked.start, true);
    expect(n).not.toContain(toIndex(blocked, 0, 0)); // squeezing between two walls
    expect(n).not.toContain(toIndex(blocked, 0, 2)); // wall above blocks this diagonal too
    expect(n).toContain(toIndex(blocked, 2, 2));
  });

  it('charges more for diagonals and heavy cells', () => {
    const g = fromAscii(['S.', '.h']);
    expect(stepCost(g, 0, 1)).toBe(1);
    expect(stepCost(g, 0, 3)).toBeCloseTo(Math.SQRT2 * WEIGHT_COST);
    expect(stepCost(g, 1, 3)).toBe(WEIGHT_COST);
  });

  it('clears walls but can keep heavy cells', () => {
    const g = fromAscii(['S#h', '#hG']);
    const kept = clearCells(g, (c) => c === WEIGHT);
    expect(countCells(kept, WALL)).toBe(0);
    expect(countCells(kept, WEIGHT)).toBe(2);
  });

  it('remaps an index into a smaller grid, clamping to the edge', () => {
    const big = createGrid(35, 61);
    expect(remapIndex(big, { rows: 15, cols: 25 }, toIndex(big, 30, 50))).toBe(14 * 25 + 24);
  });
});
