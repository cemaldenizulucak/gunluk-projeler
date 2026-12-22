import { COLS, CRYSTAL, ROWS, type Board } from '../engine/board';
import { createGame, step, type GameState, type Input } from '../engine/game';
import type { Matrix } from '../engine/pieces';

/** Draws the bottom rows of a board: '.' empty, '#' rock, '*' rock with a crystal. */
export function boardFrom(...rows: string[]): Board {
  const cells = rows.flatMap((row) => [...row].map((c) => (c === '.' ? 0 : c === '*' ? 1 + CRYSTAL : 1)));
  return [...new Array<number>(COLS * ROWS - cells.length).fill(0), ...cells];
}

export function rowsOf(board: Board, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const start = (ROWS - count + i) * COLS;
    return board.slice(start, start + COLS).map((c) => (c === 0 ? '.' : c >= CRYSTAL ? '*' : '#')).join('');
  });
}

export function gameWith(board: Board, matrix: Matrix, x: number, extra: Partial<GameState> = {}): GameState {
  return { ...createGame('marathon', 'test'), board, piece: { shape: 0, matrix, x, y: 0, drill: false }, ...extra };
}

/** Plays the inputs, then waits until the next rock is falling (or the run ends). */
export function playOut(state: GameState, ...inputs: Input[]): GameState {
  let s = step(state, inputs);
  for (let i = 0; i < 500 && (s.phase === 'clearing' || s.phase === 'settling'); i++) s = step(s);
  return s;
}
