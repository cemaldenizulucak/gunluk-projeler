import { boardFrom, gameWith, playOut, rowsOf } from '../test/helpers';
import { emptyBoard, ROWS } from './board';
import {
  CLEAR_FRAMES, createGame, fallFrames, LOCK_FRAMES, MAX_LOCK_RESETS, step, type GameState, type Input,
} from './game';
import { SHAPES } from './pieces';

const run = (s: GameState, frames: number, inputs: Input[] = []) => {
  for (let i = 0; i < frames; i++) s = step(s, inputs);
  return s;
};

describe('bag', () => {
  it('is reproducible per seed and differs between seeds', () => {
    expect(createGame('daily', 'a')).toEqual(createGame('daily', 'a'));
    expect(createGame('daily', 'a').queue).not.toEqual(createGame('daily', 'b').queue);
  });
  it('deals every level 1 shape once before repeating, and holds back the big rocks', () => {
    const s = createGame('marathon', 'bag');
    const first = [s.piece!.shape, ...s.queue.map((q) => q.shape)];
    const starters = SHAPES.filter((shape) => shape.fromLevel === 1).length;
    expect(new Set(first.slice(0, starters)).size).toBe(starters);
    expect(first.every((i) => SHAPES[i]!.fromLevel === 1)).toBe(true);
  });
});

describe('falling', () => {
  it('drops one row after the level interval and speeds up with the level', () => {
    const s = gameWith(emptyBoard(), [[1]], 4);
    expect(run(s, fallFrames(1) - 1).piece!.y).toBe(0);
    expect(run(s, fallFrames(1)).piece!.y).toBe(1);
    expect(fallFrames(5)).toBeLessThan(fallFrames(1));
    expect(fallFrames(99)).toBe(2);
  });
  it('moves until the wall stops it', () => {
    expect(run(gameWith(emptyBoard(), [[1, 1]], 1), 5, ['L']).piece!.x).toBe(0);
    expect(run(gameWith(emptyBoard(), [[1, 1]], 5), 5, ['R']).piece!.x).toBe(7);
  });
  it('kicks away from the wall when a turn does not fit', () => {
    const s = step(gameWith(emptyBoard(), [[1], [1], [1]], 8), ['X']);
    expect(s.piece).toMatchObject({ x: 6, matrix: [[1, 1, 1]] });
  });
  it('refuses a turn that fits nowhere', () => {
    const board = boardFrom(...new Array<string>(ROWS).fill('####.####'));
    const before = gameWith(board, [[1], [1], [1]], 4);
    expect(step({ ...before, piece: { ...before.piece!, y: 5 } }, ['X']).piece!.matrix).toEqual([[1], [1], [1]]);
  });
  it('locks after resting, and moves can only delay that so often', () => {
    const resting = gameWith(emptyBoard(), [[1]], 4);
    resting.piece!.y = ROWS - 1;
    expect(run(resting, LOCK_FRAMES - 1).board.some(Boolean)).toBe(false);
    expect(run(resting, LOCK_FRAMES).board.some(Boolean)).toBe(true);

    let s = resting;
    let frames = 0;
    while (!s.board.some(Boolean)) s = step(s, [frames++ % 2 ? 'L' : 'R']);
    expect(frames).toBeGreaterThan(LOCK_FRAMES);
    expect(frames).toBeLessThan(LOCK_FRAMES * (MAX_LOCK_RESETS + 2));
  });
  it('scores 1 per soft-dropped row and 2 per hard-dropped row', () => {
    expect(step(gameWith(emptyBoard(), [[1]], 4), ['S']).score).toBe(1);
    expect(step(gameWith(emptyBoard(), [[1]], 4), ['H']).score).toBe(2 * (ROWS - 1));
  });
  it('ignores inputs left over after a drop', () => {
    const s = step(gameWith(emptyBoard(), [[1]], 4), ['H', 'H', 'H']);
    expect(s.board.filter(Boolean)).toHaveLength(1);
  });
});

describe('clearing', () => {
  it('clears a layer after the flash and scores by level', () => {
    const start = gameWith(boardFrom('########.'), [[1]], 8, { level: 2, layers: 8 });
    const s = step(start, ['H']);
    expect(s.phase).toBe('clearing');
    expect(s.score - 2 * (ROWS - 1)).toBe(200);
    expect(run(s, CLEAR_FRAMES).board.some(Boolean)).toBe(false);
  });
  it('chains when falling ground completes another layer', () => {
    // The column fills row 2. The loose rock above then drops into the hole in the bottom row.
    const board = boardFrom('.......#.', '########.', '#######.#');
    const s = playOut(gameWith(board, [[1]], 8), 'H');
    expect(s.layers).toBe(2);
    expect(s.bestChain).toBe(2);
    expect(s.board.some(Boolean)).toBe(false);
    expect(s.score - 2 * (ROWS - 2)).toBe(100 + 100 * 2);
    expect(s.chain).toBe(0);
  });
  it('levels up every 8 layers', () => {
    const s = step(gameWith(boardFrom('########.'), [[1]], 8, { layers: 7 }), ['H']);
    expect(s.level).toBe(2);
    expect(s.events).toContainEqual({ type: 'levelUp' });
  });
  it('wins a sprint at 30 layers without raising the level', () => {
    const s = step(gameWith(boardFrom('########.'), [[1]], 8, { mode: 'sprint', layers: 29 }), ['H']);
    expect(s).toMatchObject({ phase: 'won', layers: 30, level: 1 });
    expect(step(s, ['H'])).toBe(s);
  });
  it('ends the run when the next rock has no room', () => {
    const full = boardFrom(...new Array<string>(ROWS).fill('.#######.'));
    expect(step(gameWith(full, [[1]], 0), ['H']).phase).toBe('over');
  });
});

describe('drill', () => {
  it('turns every 4 crystals into a drill, up to 3', () => {
    const board = boardFrom('*#######.');
    const s = step(gameWith(board, [[1]], 8, { crystals: 3 }), ['H']);
    expect(s).toMatchObject({ crystals: 0, drills: 1 });
    expect(s.events).toContainEqual({ type: 'drillReady' });
    expect(step(gameWith(board, [[1]], 8, { crystals: 3, drills: 3 }), ['H']).drills).toBe(3);
  });
  it('bores a column, then gives the swapped-out rock back', () => {
    const board = boardFrom('....#....', '....#....', '###.#.###');
    const start = gameWith(board, [[1, 2]], 0, { drills: 1 });
    const drilling = step(start, ['D']);
    expect(drilling).toMatchObject({ drills: 0, piece: { drill: true, x: 4 } });
    const s = playOut(drilling, 'H');
    expect(rowsOf(s.board, 1)).toEqual(['###...###']);
    expect(s.piece).toMatchObject({ drill: false, matrix: [[1, 2]] });
  });
  it('does nothing without a drill, while drilling, or when the top is blocked', () => {
    const none = gameWith(emptyBoard(), [[1]], 0);
    expect(step(none, ['D']).piece!.drill).toBe(false);
    const twice = step({ ...none, drills: 2 }, ['D', 'D']);
    expect(twice.drills).toBe(1);
    const blocked = gameWith(boardFrom(...new Array<string>(ROWS).fill('....#....')), [[1]], 0, { drills: 1 });
    expect(step(blocked, ['D'])).toMatchObject({ drills: 1, phase: 'falling' });
  });
});
