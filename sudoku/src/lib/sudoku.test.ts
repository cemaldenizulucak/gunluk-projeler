import { describe, expect, it } from 'vitest';
import { PUZZLE, SOLUTION } from '../test/fixtures';
import { PEERS, UNITS, bit, boxOf, candidates, conflicts, countClues, digits, gridToString, isComplete, isGrid, parseGrid, popcount } from './sudoku';

describe('geometry', () => {
  it('has 27 units of 9 cells and 20 peers per cell', () => {
    expect(UNITS).toHaveLength(27);
    expect(UNITS.every((u) => u.length === 9)).toBe(true);
    expect(PEERS.every((p) => p.length === 20)).toBe(true);
  });
  it('numbers boxes left to right, top to bottom', () => {
    expect(boxOf(0)).toBe(0);
    expect(boxOf(8)).toBe(2);
    expect(boxOf(40)).toBe(4);
    expect(boxOf(80)).toBe(8);
  });
});

describe('bit helpers', () => {
  it('counts and lists digits in a mask', () => {
    const m = bit(1) | bit(5) | bit(9);
    expect(popcount(m)).toBe(3);
    expect(digits(m)).toEqual([1, 5, 9]);
  });
});

describe('candidates and conflicts', () => {
  it('lists the digits that fit a cell', () => {
    // r1c3 of the fixture: row has 5,3,7; column has 8; box has 5,3,6,9,8.
    expect(digits(candidates(PUZZLE, 2))).toEqual([1, 2, 4]);
  });
  it('finds both cells of a duplicate', () => {
    const g = PUZZLE.slice();
    g[2] = 5;
    expect([...conflicts(g)].sort((a, b) => a - b)).toEqual([0, 2]);
    expect(conflicts(PUZZLE).size).toBe(0);
  });
  it('knows a complete grid', () => {
    expect(isComplete(SOLUTION)).toBe(true);
    expect(isComplete(PUZZLE)).toBe(false);
  });
});

describe('parse and print', () => {
  it('round-trips and ignores separators', () => {
    const text = gridToString(PUZZLE);
    expect(parseGrid(text)).toEqual(PUZZLE);
    expect(parseGrid(text.replace(/(.{9})/g, '$1\n').replace(/\./g, '0'))).toEqual(PUZZLE);
    expect(countClues(PUZZLE)).toBe(30);
  });
  it('rejects wrong lengths and characters', () => {
    expect(parseGrid('123')).toBeNull();
    expect(parseGrid('x'.repeat(81))).toBeNull();
  });
  it('validates grids', () => {
    expect(isGrid(PUZZLE)).toBe(true);
    expect(isGrid([1, 2, 3])).toBe(false);
    expect(isGrid(new Array(81).fill(10))).toBe(false);
  });
});
