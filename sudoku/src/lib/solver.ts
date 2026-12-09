import { ALL, CELLS, PEERS, UNITS, bit, candidates, conflicts, popcount, type Grid } from './sudoku';

export interface SolveResult {
  /** First solution found, or null when the puzzle has none. */
  solution: Grid | null;
  /** Solutions found, capped at `limit`. 1 means the puzzle is unique (when limit >= 2). */
  count: number;
  /** Number of guesses (search nodes) the backtracking tried. */
  steps: number;
  /** True when the search stopped early because it hit maxSteps. */
  aborted: boolean;
}

export interface SolveOptions {
  /** Stop after this many solutions (2 is enough to prove uniqueness). */
  limit?: number;
  /** Safety valve for pathological inputs. */
  maxSteps?: number;
  /** Optional random source to shuffle the digit order (used by the generator). */
  random?: () => number;
}

/**
 * Backtracking solver with bitmask bookkeeping and the "minimum remaining values" heuristic:
 * at every step it fills the empty cell with the fewest legal digits, so dead ends show up early.
 * Row/column/box usage is tracked in 27 masks, which makes "what fits here?" a few bit operations.
 */
export function solve(input: Grid, options: SolveOptions = {}): SolveResult {
  const { limit = 1, maxSteps = 2_000_000, random } = options;
  const grid = input.slice();
  if (grid.length !== CELLS || conflicts(grid).size > 0) return { solution: null, count: 0, steps: 0, aborted: false };

  const rows = new Array<number>(9).fill(0);
  const cols = new Array<number>(9).fill(0);
  const boxes = new Array<number>(9).fill(0);
  const empties: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    const v = grid[i]!;
    const r = (i / 9) | 0;
    const c = i % 9;
    const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);
    if (v) {
      rows[r]! |= bit(v);
      cols[c]! |= bit(v);
      boxes[b]! |= bit(v);
    } else empties.push(i);
  }

  let count = 0;
  let steps = 0;
  let aborted = false;
  let solution: Grid | null = null;

  const free = (i: number) => {
    const r = (i / 9) | 0;
    const c = i % 9;
    return ALL & ~(rows[r]! | cols[c]! | boxes[((r / 3) | 0) * 3 + ((c / 3) | 0)]!);
  };

  const search = (depth: number): boolean => {
    if (depth === empties.length) {
      count++;
      if (!solution) solution = grid.slice();
      return count >= limit;
    }
    // MRV: swap the most constrained remaining cell into position `depth`.
    let best = depth;
    let bestMask = free(empties[depth]!);
    let bestCount = popcount(bestMask);
    for (let k = depth + 1; k < empties.length && bestCount > 1; k++) {
      const m = free(empties[k]!);
      const n = popcount(m);
      if (n < bestCount) {
        best = k;
        bestMask = m;
        bestCount = n;
      }
    }
    if (bestCount === 0) return false;
    [empties[depth], empties[best]] = [empties[best]!, empties[depth]!];
    const i = empties[depth]!;
    const r = (i / 9) | 0;
    const c = i % 9;
    const b = ((r / 3) | 0) * 3 + ((c / 3) | 0);

    const order: number[] = [];
    for (let n = 1; n <= 9; n++) if (bestMask & bit(n)) order.push(n);
    if (random) {
      for (let k = order.length - 1; k > 0; k--) {
        const j = Math.floor(random() * (k + 1));
        [order[k], order[j]] = [order[j]!, order[k]!];
      }
    }
    for (const n of order) {
      if (++steps > maxSteps) {
        aborted = true;
        return true;
      }
      const m = bit(n);
      grid[i] = n;
      rows[r]! |= m;
      cols[c]! |= m;
      boxes[b]! |= m;
      if (search(depth + 1)) return true;
      rows[r]! &= ~m;
      cols[c]! &= ~m;
      boxes[b]! &= ~m;
      grid[i] = 0;
    }
    return false;
  };

  search(0);
  return { solution, count, steps, aborted };
}

/** 0 = no solution, 1 = unique, 2 = more than one. */
export function countSolutions(grid: Grid): 0 | 1 | 2 {
  const { count } = solve(grid, { limit: 2 });
  return Math.min(count, 2) as 0 | 1 | 2;
}

/** Fills empty cells with "obvious" digits only (naked and hidden singles). Returns how far it got. */
export function solveWithSingles(input: Grid): { grid: Grid; solved: boolean } {
  const grid = input.slice();
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < CELLS; i++) {
      if (grid[i]) continue;
      let used = 0;
      for (const p of PEERS[i]!) if (grid[p]) used |= bit(grid[p]!);
      const free = ALL & ~used;
      if (free === 0) return { grid, solved: false };
      if (popcount(free) === 1) {
        grid[i] = Math.log2(free) + 1;
        progress = true;
      }
    }
    if (!progress) {
      const placed = placeHiddenSingle(grid);
      if (placed) progress = true;
    }
  }
  return { grid, solved: grid.every((v) => v > 0) };
}


function placeHiddenSingle(grid: Grid): boolean {
  for (const unit of UNITS) {
    for (let n = 1; n <= 9; n++) {
      let spot = -1;
      let spots = 0;
      let present = false;
      for (const i of unit) {
        if (grid[i] === n) present = true;
        else if (!grid[i] && candidates(grid, i) & bit(n)) {
          spot = i;
          spots++;
        }
      }
      if (!present && spots === 1) {
        grid[spot] = n;
        return true;
      }
    }
  }
  return false;
}
