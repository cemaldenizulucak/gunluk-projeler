import { describe, expect, it } from 'vitest';
import { fromAscii } from '../test/helpers';
import { ALGORITHM_IDS, compareAll, heuristic, pathCost, search } from './algorithms';
import { createGrid, neighbors, WEIGHT_COST } from './grid';
import { randomFill } from './maze';

const OPEN = fromAscii(['S.........', '..........', '..........', '.........G']);

describe('search algorithms', () => {
  it.each(ALGORITHM_IDS)('%s finds a valid path on an open board', (algo) => {
    const r = search(OPEN, algo, { diagonal: false });
    expect(r.found).toBe(true);
    expect(r.path[0]).toBe(OPEN.start);
    expect(r.path.at(-1)).toBe(OPEN.goal);
    // every step goes to a real neighbour
    for (let k = 1; k < r.path.length; k++) expect(neighbors(OPEN, r.path[k - 1]!, false)).toContain(r.path[k]);
    expect(r.visited[0]).toBe(OPEN.start);
  });

  it('finds the Manhattan distance on an open board and A* explores less than Dijkstra', () => {
    const astar = search(OPEN, 'astar', { diagonal: false });
    const dijkstra = search(OPEN, 'dijkstra', { diagonal: false });
    expect(astar.cost).toBe(12);
    expect(dijkstra.cost).toBe(12);
    expect(astar.visited.length).toBeLessThan(dijkstra.visited.length);
  });

  it('uses diagonals when allowed', () => {
    const r = search(OPEN, 'astar', { diagonal: true });
    expect(r.cost).toBeCloseTo(6 + 3 * Math.SQRT2);
    expect(r.path).toHaveLength(10);
  });

  it('routes around heavy cells, while BFS walks straight through them', () => {
    const g = fromAscii(['.....', 'ShhhG', '.....']);
    const dijkstra = search(g, 'dijkstra', { diagonal: false });
    const bfs = search(g, 'bfs', { diagonal: false });
    expect(dijkstra.cost).toBe(6); // detour: up, 4 across, down
    expect(bfs.path).toHaveLength(5); // fewest steps
    expect(bfs.cost).toBe(3 * WEIGHT_COST + 1);
  });

  it('reports no path when the goal is walled off', () => {
    const g = fromAscii(['S..#.', '...#G', '...#.']);
    for (const algo of ALGORITHM_IDS) {
      const r = search(g, algo, { diagonal: true });
      expect(r.found).toBe(false);
      expect(r.path).toEqual([]);
      expect(r.cost).toBe(0);
      expect(r.visited).toHaveLength(9); // everything reachable was explored
    }
  });

  it('greedy can be lured into a worse path than A*', () => {
    const g = fromAscii([
      '..........',
      '.######...',
      '......#...',
      'S.....#..G',
      '......#...',
      '.######...',
      '..........',
    ]);
    const greedy = search(g, 'greedy', { diagonal: false });
    const astar = search(g, 'astar', { diagonal: false });
    expect(greedy.found).toBe(true);
    expect(greedy.cost).toBeGreaterThanOrEqual(astar.cost);
  });

  it.each([false, true])('A* always matches Dijkstra on random boards (diagonal: %s)', (diagonal) => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = randomFill(createGrid(15, 25), seed, 0.3, 0.1);
      const a = search(g, 'astar', { diagonal });
      const d = search(g, 'dijkstra', { diagonal });
      expect(a.found).toBe(d.found);
      expect(a.cost).toBeCloseTo(d.cost, 9);
      expect(pathCost(g, a.path)).toBeCloseTo(a.cost, 9);
    }
  });

  it('BFS finds the fewest steps on random boards', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = randomFill(createGrid(15, 25), seed, 0.3);
      expect(search(g, 'bfs', { diagonal: false }).path.length).toBe(search(g, 'dijkstra', { diagonal: false }).path.length);
    }
  });

  it('heuristic never overestimates (octile / Manhattan)', () => {
    const g = createGrid(10, 10);
    expect(heuristic(g, 0, 99, false)).toBe(18);
    expect(heuristic(g, 0, 99, true)).toBeCloseTo(9 * Math.SQRT2);
    expect(heuristic(g, 0, 9, true)).toBe(9);
  });

  it('compares all algorithms and marks the cheapest', () => {
    let t = 0;
    const rows = compareAll(fromAscii(['.....', 'ShhhG', '.....']), { diagonal: false }, () => (t += 2));
    expect(rows.map((r) => r.algorithm)).toEqual(ALGORITHM_IDS);
    expect(rows.find((r) => r.algorithm === 'astar')!.best).toBe(true);
    expect(rows.find((r) => r.algorithm === 'bfs')!.best).toBe(false);
    expect(rows.every((r) => r.ms === 2)).toBe(true);
  });

  it('marks nothing as cheapest when no algorithm finds a path', () => {
    const rows = compareAll(fromAscii(['S#G']), { diagonal: false });
    expect(rows.some((r) => r.best)).toBe(false);
  });
});
