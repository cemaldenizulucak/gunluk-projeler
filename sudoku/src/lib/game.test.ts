import { describe, expect, it } from 'vitest';
import { PUZZLE, SOLUTION } from '../test/fixtures';
import { deserialize, digitCounts, editGame, emptyStats, reducer, serialize, startGame, wrongCells, type Action, type State } from './game';
import { bit } from './sudoku';

const fresh = (): State => ({ stats: emptyStats(), game: startGame({ puzzle: PUZZLE, solution: SOLUTION, level: 'easy', seed: 1 }) });
const apply = (s: State, ...actions: Action[]) => actions.reduce(reducer, s);
const at = (cell: number): Action => ({ type: 'select', cell });

describe('game reducer', () => {
  it('starts on the first empty cell', () => {
    expect(fresh().game.selected).toBe(2);
  });

  it('places digits, ignores givens and toggles the same digit off', () => {
    let s = apply(fresh(), at(2), { type: 'input', n: 4 });
    expect(s.game.values[2]).toBe(4);
    s = apply(s, { type: 'input', n: 4 });
    expect(s.game.values[2]).toBe(0);
    s = apply(s, at(0), { type: 'input', n: 9 });
    expect(s.game.values[0]).toBe(5);
  });

  it('counts mistakes against the solution and marks wrong cells', () => {
    const s = apply(fresh(), at(2), { type: 'input', n: 1 });
    expect(s.game.mistakes).toBe(1);
    expect([...wrongCells(s.game)]).toEqual([2]);
  });

  it('keeps notes, and clears a digit from peer notes when it is placed', () => {
    let s = apply(fresh(), { type: 'toggle-notes' }, at(3), { type: 'input', n: 2 }, { type: 'input', n: 4 });
    expect(s.game.notes[3]).toBe(bit(2) | bit(4));
    s = apply(s, { type: 'toggle-notes' }, at(2), { type: 'input', n: 4 });
    expect(s.game.notes[3]).toBe(bit(2));
  });

  it('fills every empty cell with its candidates', () => {
    const s = apply(fresh(), { type: 'auto-notes' });
    expect(s.game.notes[0]).toBe(0);
    expect(s.game.notes[2]).toBe(bit(1) | bit(2) | bit(4));
  });

  it('undoes and redoes', () => {
    let s = apply(fresh(), at(2), { type: 'input', n: 4 }, at(3), { type: 'input', n: 6 });
    s = apply(s, { type: 'undo' });
    expect(s.game.values[3]).toBe(0);
    s = apply(s, { type: 'undo' });
    expect(s.game.values[2]).toBe(0);
    s = apply(s, { type: 'redo' }, { type: 'redo' });
    expect(s.game.values[3]).toBe(6);
    s = apply(s, { type: 'undo' }, at(5), { type: 'input', n: 8 });
    expect(s.game.future).toHaveLength(0);
  });

  it('moves with wrap-around', () => {
    const s = apply(fresh(), at(0), { type: 'move', dr: -1, dc: 0 });
    expect(s.game.selected).toBe(72);
    expect(apply(s, { type: 'move', dr: 0, dc: -1 }).game.selected).toBe(80);
  });

  it('applies a hint and counts it, without a mistake', () => {
    const s = apply(fresh(), at(40), { type: 'hint' });
    expect(s.game.values[40]).toBe(5);
    expect(s.game.hintsUsed).toBe(1);
    expect(s.game.mistakes).toBe(0);
    expect(s.game.hint?.kind).toBe('naked-single');
  });

  it('wins when the board matches, records stats, then locks', () => {
    let s = fresh();
    s = apply(s, { type: 'tick', ms: 5000 });
    for (let i = 0; i < 81; i++) if (!PUZZLE[i]) s = apply(s, at(i), { type: 'input', n: SOLUTION[i]! });
    expect(s.game.status).toBe('won');
    expect(s.stats.easy).toEqual({ played: 1, won: 1, bestMs: 5000 });
    const after = apply(s, at(2), { type: 'erase' }, { type: 'tick', ms: 1000 });
    expect(after.game.values[2]).toBe(SOLUTION[2]);
    expect(after.game.elapsedMs).toBe(5000);
  });

  it('pauses the clock and blocks input while paused', () => {
    let s = apply(fresh(), { type: 'pause', paused: true }, { type: 'tick', ms: 1000 }, at(2), { type: 'input', n: 4 });
    expect(s.game.elapsedMs).toBe(0);
    expect(s.game.values[2]).toBe(0);
    s = apply(s, { type: 'pause', paused: false }, { type: 'tick', ms: 1000 });
    expect(s.game.elapsedMs).toBe(1000);
  });

  it('reveal shows the solution; undo brings the game back', () => {
    let s = apply(fresh(), { type: 'reveal', solution: SOLUTION });
    expect(s.game.status).toBe('revealed');
    expect(s.game.values).toEqual(SOLUTION);
    s = apply(s, { type: 'undo' });
    expect(s.game.status).toBe('playing');
    expect(s.game.values).toEqual(PUZZLE);
  });

  it('restart clears progress but keeps the puzzle', () => {
    const s = apply(fresh(), at(2), { type: 'input', n: 1 }, { type: 'tick', ms: 3000 }, { type: 'restart' });
    expect(s.game.values).toEqual(PUZZLE);
    expect(s.game.mistakes).toBe(0);
    expect(s.game.elapsedMs).toBe(0);
  });

  it('counts a new game as played', () => {
    const s = apply(fresh(), { type: 'new', puzzle: { puzzle: PUZZLE, solution: SOLUTION, difficulty: 'hard', seed: 9 } });
    expect(s.stats.hard.played).toBe(1);
    expect(s.game.level).toBe('hard');
  });

  it('edit mode writes clues straight into the puzzle', () => {
    let s: State = { stats: emptyStats(), game: editGame() };
    s = apply(s, at(0), { type: 'input', n: 5 }, { type: 'hint' }, { type: 'auto-notes' });
    expect(s.game.puzzle[0]).toBe(5);
    expect(s.game.notes.every((n) => n === 0)).toBe(true);
    s = apply(s, { type: 'undo' });
    expect(s.game.puzzle[0]).toBe(0);
  });

  it('counts digits for the number pad', () => {
    expect(digitCounts(SOLUTION).slice(1)).toEqual(new Array(9).fill(9));
  });
});

describe('persistence', () => {
  it('round-trips through JSON', () => {
    const s = apply(fresh(), at(2), { type: 'input', n: 4 }, { type: 'tick', ms: 2000 });
    const back = deserialize(serialize(s))!;
    expect(back.game.values).toEqual(s.game.values);
    expect(back.game.elapsedMs).toBe(2000);
    expect(back.game.past).toHaveLength(1);
  });

  it('rejects broken or foreign data', () => {
    expect(deserialize(null)).toBeNull();
    expect(deserialize('{not json')).toBeNull();
    expect(deserialize(JSON.stringify({ v: 2 }))).toBeNull();
    expect(deserialize(JSON.stringify({ v: 1, game: { puzzle: [1, 2] } }))).toBeNull();
  });

  it('does not resume in a paused state', () => {
    const s = apply(fresh(), { type: 'pause', paused: true });
    expect(deserialize(serialize(s))!.game.paused).toBe(false);
  });
});
