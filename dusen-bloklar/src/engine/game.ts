import {
  boreColumn, clearRows, collides, COLS, emptyBoard, fullRows, hasCrystal, landingY, merge, settleStep, type Board,
} from './board';
import { DRILL_MATRIX, rotateCCW, rotateCW, SHAPES, withCrystal, type Matrix } from './pieces';
import { hashSeed, nextRandom, shuffle } from './rng';

export const FPS = 60;
export const LOCK_FRAMES = 30;
export const MAX_LOCK_RESETS = 12;
export const CLEAR_FRAMES = 18;
export const SETTLE_FRAMES = 3;
export const LAYERS_PER_LEVEL = 8;
export const SPRINT_LAYERS = 30;
export const CRYSTALS_PER_DRILL = 4;
export const MAX_DRILLS = 3;
export const PREVIEW = 3;
const CRYSTAL_EVERY = 3;
const LAYER_POINTS = [0, 100, 250, 450, 700, 1000];

export const MODES = ['marathon', 'sprint', 'daily'] as const;
export type Mode = (typeof MODES)[number];

/** Left, Right, rotate clockwise (X) / counter-clockwise (Z), Soft drop, Hard drop, Drill. */
export const INPUTS = ['L', 'R', 'X', 'Z', 'S', 'H', 'D'] as const;
export type Input = (typeof INPUTS)[number];

export interface QueuedPiece {
  shape: number;
  matrix: Matrix;
}
export interface Piece extends QueuedPiece {
  x: number;
  y: number;
  drill: boolean;
}

export type GameEvent =
  | { type: 'lock' | 'rotate' | 'levelUp' | 'drillReady' | 'over' | 'won' }
  | { type: 'bore'; removed: number }
  | { type: 'clear'; layers: number; chain: number };

export interface GameState {
  mode: Mode;
  frame: number;
  rng: number;
  board: Board;
  piece: Piece | null;
  queue: readonly QueuedPiece[];
  generated: number;
  phase: 'falling' | 'clearing' | 'settling' | 'over' | 'won';
  /** Frames left in the clearing / settling phase. */
  timer: number;
  fall: number;
  lock: number;
  lockResets: number;
  clearing: readonly number[];
  chain: number;
  bestChain: number;
  score: number;
  layers: number;
  level: number;
  crystals: number;
  drills: number;
  /** What happened during the last step: drives sound and announcements. */
  events: readonly GameEvent[];
}

/** Frames per row at a given level: about 0.8 s at level 1, 16% faster each level. */
export const fallFrames = (level: number): number => Math.max(2, Math.round(48 * 0.84 ** (level - 1)));

function refill(s: GameState): GameState {
  let { rng, generated } = s;
  const queue = [...s.queue];
  while (queue.length <= PREVIEW) {
    const available = SHAPES.map((_, i) => i).filter((i) => SHAPES[i]!.fromLevel <= s.level);
    let bag: number[];
    [bag, rng] = shuffle(available, rng);
    for (const shape of bag) {
      let matrix = SHAPES[shape]!.matrix;
      if (++generated % CRYSTAL_EVERY === 0) {
        let value: number;
        [value, rng] = nextRandom(rng);
        matrix = withCrystal(matrix, Math.floor(value * 60));
      }
      queue.push({ shape, matrix });
    }
  }
  return { ...s, rng, generated, queue };
}

function place(s: GameState, next: QueuedPiece, drill: boolean): GameState {
  const x = Math.floor((COLS - next.matrix[0]!.length) / 2);
  const piece: Piece = { ...next, x, y: 0, drill };
  const base = { ...s, piece, phase: 'falling' as const, fall: 0, lock: 0, lockResets: 0 };
  if (!collides(s.board, piece.matrix, x, 0)) return base;
  return { ...base, phase: 'over', events: [...s.events, { type: 'over' }] };
}

function spawn(s: GameState): GameState {
  const [next, ...queue] = s.queue;
  return place(refill({ ...s, queue, chain: 0 }), next!, false);
}

export function createGame(mode: Mode, seed: string): GameState {
  const empty: GameState = {
    mode, frame: 0, rng: hashSeed(seed), board: emptyBoard(), piece: null, queue: [], generated: 0,
    phase: 'falling', timer: 0, fall: 0, lock: 0, lockResets: 0, clearing: [], chain: 0, bestChain: 0,
    score: 0, layers: 0, level: 1, crystals: 0, drills: 0, events: [],
  };
  return spawn(refill(empty));
}

function collect(s: GameState, found: number): GameState {
  if (!found) return s;
  const total = s.crystals + found;
  const drills = Math.min(MAX_DRILLS, s.drills + Math.floor(total / CRYSTALS_PER_DRILL));
  const events: GameEvent[] = drills > s.drills ? [...s.events, { type: 'drillReady' }] : [...s.events];
  return { ...s, crystals: total % CRYSTALS_PER_DRILL, drills, score: s.score + found * 50 * s.level, events };
}

/** The ground is stable: score any full layers (one more link in the chain), or bring in the next rock. */
function resolve(s: GameState): GameState {
  const rows = fullRows(s.board);
  if (!rows.length) return spawn(s);

  const chain = s.chain + 1;
  const layers = s.layers + rows.length;
  const points = LAYER_POINTS[Math.min(rows.length, LAYER_POINTS.length - 1)]! * s.level * chain;
  const found = s.board.filter((cell, i) => hasCrystal(cell) && rows.includes(Math.floor(i / COLS))).length;
  let next: GameState = {
    ...s, chain, layers, bestChain: Math.max(s.bestChain, chain), score: s.score + points,
    phase: 'clearing', timer: CLEAR_FRAMES, clearing: rows,
    events: [...s.events, { type: 'clear', layers: rows.length, chain }],
  };
  next = collect(next, found);
  if (s.mode === 'sprint') {
    return layers >= SPRINT_LAYERS ? { ...next, phase: 'won', events: [...next.events, { type: 'won' }] } : next;
  }
  const level = 1 + Math.floor(layers / LAYERS_PER_LEVEL);
  return level > s.level ? { ...next, level, events: [...next.events, { type: 'levelUp' }] } : next;
}

function lockPiece(s: GameState): GameState {
  const { matrix, x, y, shape, drill } = s.piece!;
  if (drill) {
    const { board, removed, crystals } = boreColumn(s.board, x);
    const bored: GameState = {
      ...s, board, piece: null, score: s.score + removed * 10 * s.level,
      events: [...s.events, { type: 'bore', removed }],
    };
    return { ...collect(bored, crystals), phase: 'settling', timer: SETTLE_FRAMES };
  }
  return resolve({ ...s, board: merge(s.board, matrix, x, y, shape), piece: null, events: [...s.events, { type: 'lock' }] });
}

/** Sideways first, then one row up; the first position that fits wins. */
const KICKS: readonly (readonly [number, number])[] = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]];

/** A move made while resting on the ground restarts the lock timer, a limited number of times. */
function moved(s: GameState, piece: Piece): GameState {
  const reset = s.lock > 0 && s.lockResets < MAX_LOCK_RESETS;
  return reset ? { ...s, piece, lock: 0, lockResets: s.lockResets + 1 } : { ...s, piece };
}

function rotate(s: GameState, turn: (m: Matrix) => Matrix): GameState {
  const p = s.piece!;
  const matrix = turn(p.matrix);
  // Turn around the middle so long rocks don't jump sideways.
  const cx = p.x + Math.floor((p.matrix[0]!.length - matrix[0]!.length) / 2);
  for (const [dx, dy] of KICKS) {
    if (dy < 0 && s.lockResets >= MAX_LOCK_RESETS) continue;
    if (collides(s.board, matrix, cx + dx, p.y + dy)) continue;
    const next = moved(s, { ...p, matrix, x: cx + dx, y: p.y + dy });
    return {
      ...next,
      lockResets: dy < 0 ? s.lockResets + 1 : next.lockResets,
      events: [...s.events, { type: 'rotate' }],
    };
  }
  return s;
}

function applyInput(s: GameState, input: Input): GameState {
  const p = s.piece!;
  switch (input) {
    case 'L':
    case 'R': {
      const x = p.x + (input === 'L' ? -1 : 1);
      return collides(s.board, p.matrix, x, p.y) ? s : moved(s, { ...p, x });
    }
    case 'X':
      return p.drill ? s : rotate(s, rotateCW);
    case 'Z':
      return p.drill ? s : rotate(s, rotateCCW);
    case 'S':
      if (collides(s.board, p.matrix, p.x, p.y + 1)) return s;
      return { ...s, piece: { ...p, y: p.y + 1 }, fall: 0, lock: 0, score: s.score + 1 };
    case 'H': {
      const y = landingY(s.board, p.matrix, p.x, p.y);
      return lockPiece({ ...s, piece: { ...p, y }, score: s.score + 2 * (y - p.y) });
    }
    case 'D': {
      if (p.drill || s.drills < 1) return s;
      // Never let the rescue tool end the game: no room at the top means no drill.
      if (collides(s.board, DRILL_MATRIX, Math.floor((COLS - 1) / 2), 0)) return s;
      // The current rock goes back to the front of the queue and returns after the drill.
      const queue = [{ shape: p.shape, matrix: p.matrix }, ...s.queue];
      return place({ ...s, drills: s.drills - 1, queue }, { shape: 0, matrix: DRILL_MATRIX }, true);
    }
  }
}

function gravity(s: GameState): GameState {
  const p = s.piece!;
  if (collides(s.board, p.matrix, p.x, p.y + 1)) {
    return s.lock + 1 >= LOCK_FRAMES ? lockPiece(s) : { ...s, lock: s.lock + 1, fall: 0 };
  }
  if (s.fall + 1 < fallFrames(s.level)) return { ...s, fall: s.fall + 1 };
  return { ...s, piece: { ...p, y: p.y + 1 }, fall: 0, lock: 0 };
}

export const isFinished = (s: GameState): boolean => s.phase === 'over' || s.phase === 'won';

/**
 * Advances the game by exactly one 1/60 s frame. Pure: the same state and inputs always give the
 * same result, which is what makes replays possible.
 */
export function step(state: GameState, inputs: readonly Input[] = []): GameState {
  if (isFinished(state)) return state;
  let s: GameState = { ...state, frame: state.frame + 1, events: [] };

  if (s.phase === 'falling') {
    for (const input of inputs) {
      s = applyInput(s, input);
      // A drop ends this rock's turn; leftover inputs must not leak into the next one.
      if (s.phase !== 'falling' || s.events.some((e) => e.type === 'lock')) return s;
    }
    return gravity(s);
  }

  s = { ...s, timer: s.timer - 1 };
  if (s.timer > 0) return s;
  if (s.phase === 'clearing') {
    return { ...s, board: clearRows(s.board, s.clearing), clearing: [], phase: 'settling', timer: SETTLE_FRAMES };
  }
  const board = settleStep(s.board);
  return board ? { ...s, board, timer: SETTLE_FRAMES } : resolve(s);
}
