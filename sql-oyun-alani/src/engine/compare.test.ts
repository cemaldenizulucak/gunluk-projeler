import { compareResults, compareValues } from './compare';
import type { Row } from './types';

const table = (rows: Row[], columns = ['a', 'b']) => ({ columns, rows });
const expected = table([['x', 1], ['y', 2.456]]);

it('sorts values in SQLite order: NULL, numbers, text, blobs', () => {
  const values = ['a', new Uint8Array([1]), 3, null, 9007199254740993n, 2];
  expect(values.toSorted(compareValues)).toEqual([null, 2, 3, 9007199254740993n, 'a', new Uint8Array([1])]);
});

describe('compareResults', () => {
  it('accepts any order unless the task asks for one, and rounded numbers', () => {
    const actual = table([['y', 2.46], ['x', 1]]);
    expect(compareResults(expected, actual, false).pass).toBe(true);
    expect(compareResults(expected, actual, true)).toEqual({ pass: false, message: expect.stringContaining('order is not') });
  });
  it.each([
    ['columns', table([['x'], ['y']], ['a']), 'Expected 2 columns'],
    ['row count', table([['x', 1]]), 'Expected 2 rows, your query returns 1'],
    ['one wrong column', table([['x', 1], ['y', 9]]), 'column 2 (b)'],
    ['a wrong join', table([['x', 2.456], ['y', 1]]), 'Check the join'],
    ['NULL is not zero', table([['x', null], ['y', 2.456]]), 'column 2'],
  ])('explains %s', (_, actual, message) => {
    expect(compareResults(expected, actual, false)).toEqual({ pass: false, message: expect.stringContaining(message) });
  });
});
