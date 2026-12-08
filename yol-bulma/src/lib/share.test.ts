import { describe, expect, it } from 'vitest';
import { createGrid } from './grid';
import { generateMaze, randomFill } from './maze';
import { decodeGrid, encodeGrid, gridFromHash, shareUrl } from './share';

describe('share codes', () => {
  it('round-trips a board', () => {
    const g = randomFill(createGrid(23, 41), 3, 0.3, 0.1);
    const back = decodeGrid(encodeGrid(g))!;
    expect(back.cells).toEqual(g.cells);
    expect([back.rows, back.cols, back.start, back.goal]).toEqual([g.rows, g.cols, g.start, g.goal]);
  });

  it('is compact for an empty board', () => {
    expect(encodeGrid(createGrid(15, 25))).toBe(`v1.15x25.${7 * 25 + 5}.${7 * 25 + 19}.375e`);
  });

  it('keeps a maze link short enough for a URL', () => {
    expect(encodeGrid(generateMaze(createGrid(35, 61), 1)).length).toBeLessThan(2500);
  });

  it.each([
    ['', 'empty'],
    ['hello', 'garbage'],
    ['v1.10x10.0.1.100e', 'size that the app does not offer'],
    ['v1.15x25.0.1.300e', 'too few cells'],
    ['v1.15x25.0.1.400e', 'too many cells'],
    ['v1.15x25.0.0.375e', 'start equals goal'],
    ['v1.15x25.0.999.375e', 'goal off the board'],
    ['v1.15x25.0.1.0e375e', 'zero-length run'],
  ])('rejects %j (%s)', (code) => {
    expect(decodeGrid(code)).toBeNull();
  });

  it('clears walls under start and goal from a hand-edited link', () => {
    const g = decodeGrid('v1.15x25.0.1.375w')!;
    expect(g.cells[0]).toBe(0);
    expect(g.cells[1]).toBe(0);
    expect(g.cells[2]).toBe(1);
  });

  it('builds and reads a share URL', () => {
    const g = createGrid(15, 25);
    const url = shareUrl(g, 'https://example.com/app/#old');
    expect(url.startsWith('https://example.com/app/#grid=v1.15x25')).toBe(true);
    expect(gridFromHash(new URL(url).hash)!.cells).toEqual(g.cells);
    expect(gridFromHash('')).toBeNull();
  });
});
