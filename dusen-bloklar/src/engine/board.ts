import type { Matrix } from './pieces';

export const COLS = 9;
export const ROWS = 18;

/** A cell is 0 when empty, otherwise shape index + 1, plus CRYSTAL when it holds one. */
export const CRYSTAL = 16;
export type Board = readonly number[];

export const emptyBoard = (): Board => new Array<number>(COLS * ROWS).fill(0);
export const mineralOf = (cell: number): number => (cell & (CRYSTAL - 1)) - 1;
export const hasCrystal = (cell: number): boolean => (cell & CRYSTAL) !== 0;

export function collides(board: Board, m: Matrix, x: number, y: number): boolean {
  return m.some((row, r) =>
    row.some((v, c) => {
      if (!v) return false;
      const cx = x + c;
      const cy = y + r;
      return cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS || board[cy * COLS + cx] !== 0;
    }),
  );
}

export function merge(board: Board, m: Matrix, x: number, y: number, mineral: number): Board {
  const out = [...board];
  m.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v) out[(y + r) * COLS + x + c] = mineral + 1 + (v === 2 ? CRYSTAL : 0);
    }),
  );
  return out;
}

/** Row where the piece would land if dropped straight down. */
export function landingY(board: Board, m: Matrix, x: number, y: number): number {
  let ly = y;
  while (!collides(board, m, x, ly + 1)) ly++;
  return ly;
}

export function fullRows(board: Board): number[] {
  const rows: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    if (board.slice(r * COLS, (r + 1) * COLS).every(Boolean)) rows.push(r);
  }
  return rows;
}

/** Empties the rows but leaves the gap: `settleStep` decides what falls into it. */
export function clearRows(board: Board, rows: readonly number[]): Board {
  return board.map((cell, i) => (rows.includes(Math.floor(i / COLS)) ? 0 : cell));
}

export function boreColumn(board: Board, x: number): { board: Board; removed: number; crystals: number } {
  let removed = 0;
  let crystals = 0;
  const out = board.map((cell, i) => {
    if (i % COLS !== x || !cell) return cell;
    removed++;
    if (hasCrystal(cell)) crystals++;
    return 0;
  });
  return { board: out, removed, crystals };
}

/** Flood fill from the floor: every rock reached is held up by the ground. */
export function supported(board: Board): boolean[] {
  const seen = new Array<boolean>(board.length).fill(false);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (board[i] && !seen[i]) {
      seen[i] = true;
      stack.push(i);
    }
  };
  for (let c = 0; c < COLS; c++) visit((ROWS - 1) * COLS + c);
  while (stack.length) {
    const i = stack.pop()!;
    const c = i % COLS;
    if (c > 0) visit(i - 1);
    if (c < COLS - 1) visit(i + 1);
    if (i >= COLS) visit(i - COLS);
    if (i < (ROWS - 1) * COLS) visit(i + COLS);
  }
  return seen;
}

/** Moves every unsupported rock down one row. Returns null once the ground is stable. */
export function settleStep(board: Board): Board | null {
  const held = supported(board);
  if (board.every((cell, i) => !cell || held[i])) return null;
  const out = board.map((cell, i) => (held[i] ? cell : 0));
  board.forEach((cell, i) => {
    if (cell && !held[i]) out[i + COLS] = cell;
  });
  return out;
}

/** Height of the tallest column, in rows. */
export function stackHeight(board: Board): number {
  const top = board.findIndex(Boolean);
  return top < 0 ? 0 : ROWS - Math.floor(top / COLS);
}
