import { colOf, neighbors, rowOf, stepCost, type Grid } from './grid';
import { MinHeap } from './heap';

export type Algorithm = 'astar' | 'dijkstra' | 'bfs' | 'greedy';

export const ALGORITHMS: Record<Algorithm, { name: string; short: string; weighted: boolean; optimal: boolean; about: string }> = {
  astar: {
    name: 'A* search',
    short: 'A*',
    weighted: true,
    optimal: true,
    about: 'Dijkstra plus a distance-to-goal guess (heuristic). Still finds the cheapest path, but explores far fewer cells.',
  },
  dijkstra: {
    name: "Dijkstra's algorithm",
    short: 'Dijkstra',
    weighted: true,
    optimal: true,
    about: 'Always expands the cheapest cell found so far. Respects weights and finds the cheapest path, but searches in every direction.',
  },
  bfs: {
    name: 'Breadth-first search',
    short: 'BFS',
    weighted: false,
    optimal: false,
    about: 'Explores in rings of equal step count. Finds the path with the fewest steps, but ignores weights, so it can walk through heavy cells.',
  },
  greedy: {
    name: 'Greedy best-first',
    short: 'Greedy',
    weighted: true,
    optimal: false,
    about: 'Only follows the distance-to-goal guess. Very fast, but can be lured into long detours: no guarantee of the best path.',
  },
};

export const ALGORITHM_IDS = Object.keys(ALGORITHMS) as Algorithm[];

export interface SearchOptions {
  diagonal: boolean;
}

export interface SearchResult {
  algorithm: Algorithm;
  /** Cells in the order they were expanded (for the animation). */
  visited: number[];
  /** Cells from start to goal, both included; empty when no path exists. */
  path: number[];
  found: boolean;
  /** Real cost of the path (weights and diagonals counted), 0 when not found. */
  cost: number;
}

/** Admissible distance guess: Manhattan for 4 directions, octile for 8. */
export function heuristic(grid: Grid, a: number, b: number, diagonal: boolean): number {
  const dr = Math.abs(rowOf(grid, a) - rowOf(grid, b));
  const dc = Math.abs(colOf(grid, a) - colOf(grid, b));
  if (!diagonal) return dr + dc;
  return Math.max(dr, dc) + (Math.SQRT2 - 1) * Math.min(dr, dc);
}

export function pathCost(grid: Grid, path: readonly number[]): number {
  let cost = 0;
  for (let k = 1; k < path.length; k++) cost += stepCost(grid, path[k - 1]!, path[k]!);
  return cost;
}

function rebuild(prev: Int32Array, goal: number): number[] {
  const path: number[] = [];
  for (let at = goal; at !== -1; at = prev[at]!) path.push(at);
  return path.reverse();
}

function finish(grid: Grid, algorithm: Algorithm, visited: number[], prev: Int32Array, found: boolean): SearchResult {
  const path = found ? rebuild(prev, grid.goal) : [];
  return { algorithm, visited, path, found, cost: found ? pathCost(grid, path) : 0 };
}

function bfs(grid: Grid, opts: SearchOptions): SearchResult {
  const prev = new Int32Array(grid.cells.length).fill(-1);
  const seen = new Uint8Array(grid.cells.length);
  const visited: number[] = [];
  const queue = [grid.start];
  seen[grid.start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    visited.push(cur);
    if (cur === grid.goal) return finish(grid, 'bfs', visited, prev, true);
    for (const n of neighbors(grid, cur, opts.diagonal)) {
      if (seen[n]) continue;
      seen[n] = 1;
      prev[n] = cur;
      queue.push(n);
    }
  }
  return finish(grid, 'bfs', visited, prev, false);
}

/** One loop for Dijkstra, A* and greedy: they only differ in how a cell is ranked. */
function bestFirst(grid: Grid, algorithm: Exclude<Algorithm, 'bfs'>, opts: SearchOptions): SearchResult {
  const n = grid.cells.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const visited: number[] = [];
  const h = (i: number) => heuristic(grid, i, grid.goal, opts.diagonal);
  const rank = (g: number, hv: number) => (algorithm === 'dijkstra' ? g : algorithm === 'astar' ? g + hv : hv);

  const open = new MinHeap();
  dist[grid.start] = 0;
  open.push(grid.start, rank(0, h(grid.start)), h(grid.start));

  while (open.size > 0) {
    const cur = open.pop()!;
    if (closed[cur]) continue; // stale heap entry
    closed[cur] = 1;
    visited.push(cur);
    if (cur === grid.goal) return finish(grid, algorithm, visited, prev, true);
    for (const nb of neighbors(grid, cur, opts.diagonal)) {
      if (closed[nb]) continue;
      const g = dist[cur]! + stepCost(grid, cur, nb);
      // Greedy never re-opens a cell once it has a parent: that is what makes it greedy.
      if (algorithm === 'greedy' ? prev[nb] !== -1 || nb === grid.start : g >= dist[nb]!) continue;
      dist[nb] = g;
      prev[nb] = cur;
      const hv = h(nb);
      open.push(nb, rank(g, hv), hv);
    }
  }
  return finish(grid, algorithm, visited, prev, false);
}

export function search(grid: Grid, algorithm: Algorithm, opts: SearchOptions): SearchResult {
  return algorithm === 'bfs' ? bfs(grid, opts) : bestFirst(grid, algorithm, opts);
}

export interface ComparisonRow extends SearchResult {
  ms: number;
  /** Path cost equals the cheapest cost any algorithm found. */
  best: boolean;
}

/** Runs every algorithm on the same grid. */
export function compareAll(grid: Grid, opts: SearchOptions, now: () => number = () => performance.now()): ComparisonRow[] {
  const rows = ALGORITHM_IDS.map((id) => {
    const t0 = now();
    const r = search(grid, id, opts);
    return { ...r, ms: now() - t0, best: false };
  });
  const found = rows.filter((r) => r.found);
  const min = Math.min(...found.map((r) => r.cost));
  for (const r of rows) r.best = r.found && Math.abs(r.cost - min) < 1e-9;
  return rows;
}
