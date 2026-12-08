/** A cell is one byte: empty, wall or a "heavy" cell that costs more to cross. */
export const EMPTY = 0;
export const WALL = 1;
export const WEIGHT = 2;
export type Cell = typeof EMPTY | typeof WALL | typeof WEIGHT;

/** Crossing a heavy cell costs this many times a normal step. */
export const WEIGHT_COST = 5;

export interface Grid {
  rows: number;
  cols: number;
  /** Row-major cells, length rows * cols. */
  cells: Uint8Array;
  start: number;
  goal: number;
}

export const SIZES = {
  small: { rows: 15, cols: 25 },
  medium: { rows: 23, cols: 41 },
  large: { rows: 35, cols: 61 },
} as const;
export type SizeName = keyof typeof SIZES;

export const toIndex = (grid: Pick<Grid, 'cols'>, row: number, col: number) => row * grid.cols + col;
export const rowOf = (grid: Pick<Grid, 'cols'>, i: number) => Math.floor(i / grid.cols);
export const colOf = (grid: Pick<Grid, 'cols'>, i: number) => i % grid.cols;

/** An empty grid with start on the left and goal on the right, both on the middle row. */
export function createGrid(rows: number, cols: number): Grid {
  const mid = Math.floor(rows / 2);
  return {
    rows,
    cols,
    cells: new Uint8Array(rows * cols),
    start: mid * cols + Math.floor(cols / 5),
    goal: mid * cols + cols - 1 - Math.floor(cols / 5),
  };
}

/** Returns a copy with one cell changed. Start and goal can never be covered. */
export function setCell(grid: Grid, i: number, value: Cell): Grid {
  if (i < 0 || i >= grid.cells.length || i === grid.start || i === grid.goal) return grid;
  if (grid.cells[i] === value) return grid;
  const cells = grid.cells.slice();
  cells[i] = value;
  return { ...grid, cells };
}

/** Moves start or goal. The target cell is cleared, so an endpoint never sits on a wall. */
export function moveEndpoint(grid: Grid, which: 'start' | 'goal', i: number): Grid {
  if (i < 0 || i >= grid.cells.length) return grid;
  const other = which === 'start' ? grid.goal : grid.start;
  if (i === other || i === grid[which]) return grid;
  const cells = grid.cells.slice();
  cells[i] = EMPTY;
  return { ...grid, cells, [which]: i };
}

export function clearCells(grid: Grid, keep: (cell: number) => boolean = () => false): Grid {
  const cells = grid.cells.map((c) => (keep(c) ? c : EMPTY));
  return { ...grid, cells };
}

/** Moves a cell index into a grid of another size, keeping its row/column where possible. */
export function remapIndex(from: Grid, to: Pick<Grid, 'rows' | 'cols'>, i: number): number {
  const r = Math.min(rowOf(from, i), to.rows - 1);
  const c = Math.min(colOf(from, i), to.cols - 1);
  return r * to.cols + c;
}

const STRAIGHT: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
const DIAGONAL: ReadonlyArray<readonly [number, number]> = [
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

/**
 * Walkable neighbours of a cell. Diagonal moves are only allowed when both
 * side cells are open, so a path never squeezes between two walls' corners.
 */
export function neighbors(grid: Grid, i: number, diagonal: boolean): number[] {
  const r = rowOf(grid, i);
  const c = colOf(grid, i);
  const out: number[] = [];
  const open = (rr: number, cc: number) =>
    rr >= 0 && rr < grid.rows && cc >= 0 && cc < grid.cols && grid.cells[rr * grid.cols + cc] !== WALL;
  for (const [dr, dc] of STRAIGHT) if (open(r + dr, c + dc)) out.push((r + dr) * grid.cols + c + dc);
  if (diagonal) {
    for (const [dr, dc] of DIAGONAL) {
      if (open(r + dr, c + dc) && open(r + dr, c) && open(r, c + dc)) out.push((r + dr) * grid.cols + c + dc);
    }
  }
  return out;
}

/** Cost of stepping from a to its neighbour b: 1 or √2, times the weight of the cell you enter. */
export function stepCost(grid: Grid, a: number, b: number): number {
  const diag = rowOf(grid, a) !== rowOf(grid, b) && colOf(grid, a) !== colOf(grid, b);
  const base = diag ? Math.SQRT2 : 1;
  return grid.cells[b] === WEIGHT ? base * WEIGHT_COST : base;
}

export function countCells(grid: Grid, value: Cell): number {
  let n = 0;
  for (const c of grid.cells) if (c === value) n++;
  return n;
}
