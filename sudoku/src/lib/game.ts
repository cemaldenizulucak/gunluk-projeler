import type { Difficulty, Puzzle } from './generator';
import { findHint, type Hint } from './hints';
import { CELLS, PEERS, bit, candidates, colOf, emptyGrid, isGrid, rowOf, type Grid } from './sudoku';

export type Level = Difficulty | 'custom';
export type Mode = 'play' | 'edit';
export type Status = 'playing' | 'won' | 'revealed';

interface Snapshot {
  values: Grid;
  notes: number[];
}

export interface Game {
  mode: Mode;
  /** Clues (givens). In edit mode this is the puzzle being typed in. */
  puzzle: Grid;
  solution: Grid | null;
  level: Level;
  seed: number | null;
  values: Grid;
  /** Pencil marks per cell as 9-bit masks. */
  notes: number[];
  selected: number | null;
  notesMode: boolean;
  past: Snapshot[];
  future: Snapshot[];
  mistakes: number;
  hintsUsed: number;
  elapsedMs: number;
  paused: boolean;
  status: Status;
  hint: Hint | null;
}

export interface LevelRecord {
  played: number;
  won: number;
  bestMs: number | null;
}
export type Stats = { [K in Difficulty]: LevelRecord };

export interface State {
  game: Game;
  stats: Stats;
}

export type Action =
  | { type: 'new'; puzzle: Puzzle }
  | { type: 'play-custom'; puzzle: Grid; solution: Grid }
  | { type: 'edit' }
  | { type: 'edit-load'; grid: Grid }
  | { type: 'select'; cell: number }
  | { type: 'move'; dr: number; dc: number }
  | { type: 'input'; n: number }
  | { type: 'erase' }
  | { type: 'toggle-notes' }
  | { type: 'auto-notes' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'hint' }
  | { type: 'reveal'; solution: Grid }
  | { type: 'restart' }
  | { type: 'tick'; ms: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'dismiss-hint' }
  | { type: 'restore'; game: Game };

const HISTORY = 300;

export const emptyStats = (): Stats => ({
  easy: { played: 0, won: 0, bestMs: null },
  medium: { played: 0, won: 0, bestMs: null },
  hard: { played: 0, won: 0, bestMs: null },
  expert: { played: 0, won: 0, bestMs: null },
});

export function startGame(p: { puzzle: Grid; solution: Grid | null; level: Level; seed: number | null }): Game {
  return {
    mode: 'play',
    puzzle: p.puzzle.slice(),
    solution: p.solution,
    level: p.level,
    seed: p.seed,
    values: p.puzzle.slice(),
    notes: new Array<number>(CELLS).fill(0),
    selected: p.puzzle.findIndex((v) => v === 0),
    notesMode: false,
    past: [],
    future: [],
    mistakes: 0,
    hintsUsed: 0,
    elapsedMs: 0,
    paused: false,
    status: 'playing',
    hint: null,
  };
}

export function editGame(grid: Grid = emptyGrid()): Game {
  return { ...startGame({ puzzle: grid, solution: null, level: 'custom', seed: null }), mode: 'edit', selected: 0 };
}

export const isGiven = (g: Game, i: number) => g.mode === 'play' && g.puzzle[i]! > 0;
export const isLocked = (g: Game) => g.mode === 'play' && (g.status !== 'playing' || g.paused);

/** Cells whose digit disagrees with the known solution. */
export function wrongCells(g: Game): Set<number> {
  const out = new Set<number>();
  if (!g.solution || g.mode !== 'play') return out;
  g.values.forEach((v, i) => {
    if (v && v !== g.solution![i]) out.add(i);
  });
  return out;
}

/** How many of each digit are on the board (for the number pad: a digit placed 9 times is done). */
export function digitCounts(values: Grid): number[] {
  const counts = new Array<number>(10).fill(0);
  for (const v of values) counts[v]!++;
  return counts;
}

function withHistory(g: Game, next: Partial<Game>): Game {
  const past = [...g.past, { values: g.values, notes: g.notes }].slice(-HISTORY);
  return { ...g, ...next, past, future: [], hint: next.hint ?? null };
}

function place(g: Game, i: number, n: number, fromHint = false): Game {
  const values = g.values.slice();
  const notes = g.notes.slice();
  values[i] = n;
  notes[i] = 0;
  // Placing a digit clears it from the pencil marks of every peer, like on paper.
  for (const p of PEERS[i]!) notes[p]! &= ~bit(n);
  const wrong = g.mode === 'play' && g.solution !== null && n !== g.solution[i];
  const won = g.mode === 'play' && g.solution !== null && values.every((v, k) => v === g.solution![k]);
  return withHistory(g, {
    values,
    notes,
    mistakes: g.mistakes + (wrong && !fromHint ? 1 : 0),
    status: won ? 'won' : g.status,
  });
}

function reduceGame(g: Game, action: Action): Game {
  switch (action.type) {
    case 'select':
      return action.cell >= 0 && action.cell < CELLS ? { ...g, selected: action.cell } : g;
    case 'move': {
      const cur = g.selected ?? 0;
      const r = (rowOf(cur) + action.dr + 9) % 9;
      const c = (colOf(cur) + action.dc + 9) % 9;
      return { ...g, selected: r * 9 + c };
    }
    case 'toggle-notes':
      return { ...g, notesMode: !g.notesMode };
    case 'dismiss-hint':
      return { ...g, hint: null };
    case 'tick':
      return g.mode === 'play' && g.status === 'playing' && !g.paused ? { ...g, elapsedMs: g.elapsedMs + action.ms } : g;
    case 'pause':
      return g.mode === 'play' && g.status === 'playing' ? { ...g, paused: action.paused } : g;
  }

  // Undo right after "Solve" takes the solution back off the board so the player can carry on.
  if (action.type === 'undo' && g.status === 'revealed' && g.past.length) {
    const prev = g.past.at(-1)!;
    return { ...g, values: prev.values, notes: prev.notes, past: g.past.slice(0, -1), status: 'playing', hint: null };
  }
  if (isLocked(g)) return g;

  switch (action.type) {
    case 'input': {
      const i = g.selected;
      if (i === null || isGiven(g, i) || action.n < 1 || action.n > 9) return g;
      if (g.mode === 'edit') {
        const values = g.values.slice();
        values[i] = values[i] === action.n ? 0 : action.n;
        return withHistory(g, { values, puzzle: values });
      }
      if (g.notesMode) {
        if (g.values[i]) return g;
        const notes = g.notes.slice();
        notes[i]! ^= bit(action.n);
        return withHistory(g, { notes });
      }
      if (g.values[i] === action.n) return withHistory(g, { values: Object.assign(g.values.slice(), { [i]: 0 }) });
      return place(g, i, action.n);
    }
    case 'erase': {
      const i = g.selected;
      if (i === null || isGiven(g, i) || (!g.values[i] && !g.notes[i])) return g;
      const values = g.values.slice();
      const notes = g.notes.slice();
      values[i] = 0;
      notes[i] = 0;
      return withHistory(g, g.mode === 'edit' ? { values, puzzle: values } : { values, notes });
    }
    case 'auto-notes': {
      if (g.mode !== 'play') return g;
      const notes = g.values.map((v, i) => (v ? 0 : candidates(g.values, i)));
      return withHistory(g, { notes });
    }
    case 'undo': {
      const prev = g.past.at(-1);
      if (!prev) return g;
      return {
        ...g,
        values: prev.values,
        notes: prev.notes,
        puzzle: g.mode === 'edit' ? prev.values : g.puzzle,
        past: g.past.slice(0, -1),
        future: [{ values: g.values, notes: g.notes }, ...g.future],
        hint: null,
      };
    }
    case 'redo': {
      const next = g.future[0];
      if (!next) return g;
      return {
        ...g,
        values: next.values,
        notes: next.notes,
        puzzle: g.mode === 'edit' ? next.values : g.puzzle,
        past: [...g.past, { values: g.values, notes: g.notes }],
        future: g.future.slice(1),
        hint: null,
      };
    }
    case 'hint': {
      if (g.mode !== 'play' || !g.solution) return g;
      const hint = findHint(g.values, g.solution, g.selected);
      if (!hint) return g;
      if (hint.kind === 'mistake') return { ...g, selected: hint.cell, hint, hintsUsed: g.hintsUsed + 1 };
      const next = place({ ...g, selected: hint.cell }, hint.cell, hint.value, true);
      return { ...next, hint, hintsUsed: g.hintsUsed + 1 };
    }
    case 'reveal': {
      if (g.mode === 'play') {
        return withHistory(g, { values: action.solution.slice(), notes: new Array<number>(CELLS).fill(0), status: 'revealed' });
      }
      return g;
    }
    case 'restart':
      if (g.mode === 'edit') return editGame();
      return { ...startGame({ puzzle: g.puzzle, solution: g.solution, level: g.level, seed: g.seed }) };
    default:
      return g;
  }
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'new': {
      const { puzzle, solution, difficulty, seed } = action.puzzle;
      const stats = { ...state.stats, [difficulty]: { ...state.stats[difficulty], played: state.stats[difficulty].played + 1 } };
      return { stats, game: startGame({ puzzle, solution, level: difficulty, seed }) };
    }
    case 'play-custom':
      return { ...state, game: startGame({ puzzle: action.puzzle, solution: action.solution, level: 'custom', seed: null }) };
    case 'edit':
      return { ...state, game: editGame() };
    case 'edit-load':
      return { ...state, game: editGame(action.grid) };
    case 'restore':
      return { ...state, game: action.game };
  }
  const game = reduceGame(state.game, action);
  if (game === state.game) return state;
  let stats = state.stats;
  // Count a win once, at the moment the last correct digit lands.
  if (state.game.status === 'playing' && game.status === 'won' && game.level !== 'custom') {
    const rec = stats[game.level];
    stats = {
      ...stats,
      [game.level]: { played: Math.max(rec.played, rec.won + 1), won: rec.won + 1, bestMs: rec.bestMs === null ? game.elapsedMs : Math.min(rec.bestMs, game.elapsedMs) },
    };
  }
  return { game, stats };
}

/* ---------- persistence ---------- */

export const STORAGE_KEY = 'sudoku-studio:v1';

export function serialize(state: State): string {
  const { game, stats } = state;
  // Keep the last 50 undo steps on disk; plenty for a refresh, small enough for localStorage.
  return JSON.stringify({ v: 1, stats, game: { ...game, hint: null, past: game.past.slice(-50), future: [] } });
}

/** Reads saved state, rejecting anything malformed instead of crashing the app. */
export function deserialize(raw: string | null): State | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { v?: number; stats?: Stats; game?: Game };
    const g = data.game;
    if (data.v !== 1 || !g || !isGrid(g.puzzle) || !isGrid(g.values) || !Array.isArray(g.notes) || g.notes.length !== CELLS) return null;
    if (g.solution !== null && !isGrid(g.solution)) return null;
    if (g.mode !== 'play' && g.mode !== 'edit') return null;
    const stats = emptyStats();
    for (const k of Object.keys(stats) as Difficulty[]) {
      const r = data.stats?.[k];
      if (r && Number.isFinite(r.played) && Number.isFinite(r.won)) stats[k] = { played: r.played, won: r.won, bestMs: r.bestMs ?? null };
    }
    const past = Array.isArray(g.past) ? g.past.filter((s) => isGrid(s?.values) && Array.isArray(s.notes)) : [];
    return {
      stats,
      game: {
        ...g,
        past,
        future: [],
        hint: null,
        selected: Number.isInteger(g.selected) ? g.selected : 0,
        elapsedMs: Number.isFinite(g.elapsedMs) ? g.elapsedMs : 0,
        mistakes: Number.isFinite(g.mistakes) ? g.mistakes : 0,
        hintsUsed: Number.isFinite(g.hintsUsed) ? g.hintsUsed : 0,
        // Always come back paused-free but never mid-"paused" by accident.
        paused: false,
      },
    };
  } catch {
    return null;
  }
}
