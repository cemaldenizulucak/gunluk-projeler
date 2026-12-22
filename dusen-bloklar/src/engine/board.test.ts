import { boardFrom, rowsOf } from '../test/helpers';
import { boreColumn, clearRows, collides, emptyBoard, fullRows, landingY, merge, ROWS, settleStep, stackHeight } from './board';
import { rotateCCW, rotateCW, SHAPES, withCrystal } from './pieces';

describe('rotation', () => {
  it('turns clockwise and keeps the crystal on its cell', () => {
    expect(rotateCW([[2, 0], [1, 1]])).toEqual([[1, 2], [1, 0]]);
  });
  it.each(SHAPES.map((s) => [s.name, s.matrix] as const))('%s: four turns or one turn each way is a no-op', (_, m) => {
    expect(rotateCW(rotateCW(rotateCW(rotateCW(m))))).toEqual(m);
    expect(rotateCCW(rotateCW(m))).toEqual(m);
  });
  it('places exactly one crystal, wrapping the index', () => {
    expect(withCrystal([[0, 1], [1, 1]], 4)).toEqual([[0, 1], [2, 1]]);
  });
});

describe('board', () => {
  it('collides with walls, floor and rocks', () => {
    const board = boardFrom('#........');
    expect(collides(board, [[1]], -1, 0)).toBe(true);
    expect(collides(board, [[1]], 9, 0)).toBe(true);
    expect(collides(board, [[1]], 3, ROWS)).toBe(true);
    expect(collides(board, [[1]], 0, ROWS - 1)).toBe(true);
    expect(collides(board, [[0, 1]], 0, ROWS - 1)).toBe(false);
  });
  it('finds the landing row and merges with crystals', () => {
    const board = boardFrom('###......');
    expect(landingY(board, [[1, 2]], 1, 0)).toBe(ROWS - 2);
    expect(rowsOf(merge(board, [[1, 2]], 1, ROWS - 2, 3), 2)).toEqual(['.#*......', '###......']);
  });
  it('finds and empties full rows without moving anything', () => {
    const board = boardFrom('#........', '#########', '##.######');
    expect(fullRows(board)).toEqual([ROWS - 2]);
    expect(rowsOf(clearRows(board, [ROWS - 2]), 3)).toEqual(['#........', '.........', '##.######']);
  });
  it('bores one column and counts what came out', () => {
    const result = boreColumn(boardFrom('.*.......', '.#.......', '##.......'), 1);
    expect(result).toMatchObject({ removed: 3, crystals: 1 });
    expect(rowsOf(result.board, 2)).toEqual(['.........', '#........']);
  });
  it('measures the stack', () => {
    expect(stackHeight(emptyBoard())).toBe(0);
    expect(stackHeight(boardFrom('#........', '.........', '#........'))).toBe(3);
  });
});

describe('settleStep', () => {
  it('returns null when everything rests on the ground', () => {
    expect(settleStep(boardFrom('##.......', '.#.......'))).toBeNull();
  });
  it('drops loose groups one row and leaves overhangs that are still attached', () => {
    const board = boardFrom('##...###.', '.....#...', '.......#.', '#........');
    // Both top groups float; the single rock on row 3 floats too; only the corner rock is on the floor.
    expect(rowsOf(settleStep(board)!, 4)).toEqual(['.........', '##...###.', '.....#...', '#......#.']);
    expect(settleStep(boardFrom('###......', '#........'))).toBeNull();
  });
  it('keeps a falling group in shape until any part of it touches ground', () => {
    let board = boardFrom('####.....', '#..#.....', '.........', '.........', '...#.....');
    for (let next = settleStep(board); next; next = settleStep(board)) board = next;
    expect(rowsOf(board, 5)).toEqual(['.........', '.........', '####.....', '#..#.....', '...#.....']);
  });
});
