/**
 * Core Sudoku model. A grid is a flat array of 81 numbers (row-major), 0 = empty.
 * Candidates are 9-bit masks: bit (n - 1) set means digit n is still possible.
 * Everything here is framework-free so it can run in tests, React and a Web Worker.
 */
export type Grid = number[];

export const SIZE = 9;
export const CELLS = 81;
export const ALL = 0x1ff;

export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** The 27 units (9 rows, 9 columns, 9 boxes) as lists of cell indexes. */
export const UNITS: number[][] = (() => {
  const units: number[][] = [];
  for (let r = 0; r < 9; r++) units.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) units.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = Math.floor(b / 3) * 3;
    const c0 = (b % 3) * 3;
    units.push(Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)));
  }
  return units;
})();

/** For every cell, the 20 other cells that share its row, column or box. */
export const PEERS: number[][] = Array.from({ length: CELLS }, (_, i) => {
  const set = new Set<number>();
  for (let k = 0; k < CELLS; k++) {
    if (k !== i && (rowOf(k) === rowOf(i) || colOf(k) === colOf(i) || boxOf(k) === boxOf(i))) set.add(k);
  }
  return [...set];
});

export const bit = (n: number) => 1 << (n - 1);

export function popcount(mask: number): number {
  let c = 0;
  while (mask) {
    mask &= mask - 1;
    c++;
  }
  return c;
}

/** Digits contained in a mask, ascending. */
export function digits(mask: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) if (mask & bit(n)) out.push(n);
  return out;
}

export const emptyGrid = (): Grid => new Array<number>(CELLS).fill(0);

/** Digits that can legally go in cell i, given the other filled cells. */
export function candidates(grid: Grid, i: number): number {
  let used = 0;
  for (const p of PEERS[i]!) if (grid[p]) used |= bit(grid[p]!);
  return ALL & ~used;
}

/** Cells whose value repeats somewhere in their row, column or box. */
export function conflicts(grid: Grid): Set<number> {
  const bad = new Set<number>();
  for (const unit of UNITS) {
    const seen = new Map<number, number>();
    for (const i of unit) {
      const v = grid[i]!;
      if (!v) continue;
      const prev = seen.get(v);
      if (prev !== undefined) {
        bad.add(prev);
        bad.add(i);
      } else seen.set(v, i);
    }
  }
  return bad;
}

export const isComplete = (grid: Grid) => grid.every((v) => v > 0) && conflicts(grid).size === 0;

/** Parses 81 characters: digits 1-9 are clues, 0 or . is empty. Whitespace and | - + separators are ignored. */
export function parseGrid(text: string): Grid | null {
  const chars = text.replace(/[\s|+\-]/g, '');
  if (chars.length !== CELLS || !/^[0-9.]+$/.test(chars)) return null;
  return [...chars].map((ch) => (ch === '.' ? 0 : Number(ch)));
}

export const gridToString = (grid: Grid) => grid.map((v) => (v ? String(v) : '.')).join('');

export const countClues = (grid: Grid) => grid.filter((v) => v > 0).length;

export function isGrid(value: unknown): value is Grid {
  return Array.isArray(value) && value.length === CELLS && value.every((v) => Number.isInteger(v) && v >= 0 && v <= 9);
}
