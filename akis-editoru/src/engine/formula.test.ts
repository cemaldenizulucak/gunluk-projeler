import { compileFormula, FormulaError, parseFormula } from './formula';
import type { Cell } from './values';

const run = (source: string, row: Record<string, Cell> = {}) => compileFormula(parseFormula(source), Object.keys(row))(Object.values(row));
const problem = (source: string): FormulaError => {
  try {
    run(source, { qty: 2 });
  } catch (error) {
    if (error instanceof FormulaError) return error;
  }
  throw new Error('expected a FormulaError');
};

describe('formula', () => {
  it.each<[string, Cell]>([
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['10 - 4 - 3', 3],
    ['-2 * 3', -6],
    ['7 % 4', 3],
    ['1 + 1 = 2 and 3 > 2', true],
    ['not 1 = 2', true],
    ['"a" & 1.5 & "b"', 'a1.5b'],
    ['1 <> 1 or 2 != 3', true],
    ['round(2.345, 2)', 2.35],
    ['round(1.005, 2)', 1.01],
    ['max(1, 5, 3) - min(4, 2)', 3],
    ['month("2026-03-09")', 3],
    ['upper("ab") & length("abc")', 'AB3'],
  ])('%s', (source, expected) => expect(run(source)).toBe(expected));

  it('reads columns, also with spaces and other letters, ignoring case when needed', () => {
    expect(run('qty * [unit price]', { qty: 3, 'unit price': 2 })).toBe(6);
    expect(run('Qty + 1', { qty: 3 })).toBe(4);
    expect(run('ağırlık * 2', { ağırlık: 4 })).toBe(8);
  });

  it('gives an empty cell instead of NaN or infinity', () => {
    expect(run('1 / 0')).toBeNull();
    expect(run('a * 2', { a: null })).toBeNull();
    expect(run('a * 2', { a: 'text' })).toBeNull();
    expect(run('sqrt(-1)')).toBeNull();
  });

  it('runs only the chosen branch of if()', () => {
    expect(run('if(rain > 1, "wet", "dry")', { rain: 3 })).toBe('wet');
    expect(run('if(rain > 1, "wet", "dry")', { rain: null })).toBe('dry');
  });

  it.each([
    ['', 'Write a formula', 0],
    ['1 +', 'ends too early', 3],
    ['(1 + 2', 'Missing “)”', 6],
    ['1 2', 'Unexpected “2”', 2],
    ['qty $ 2', 'Unexpected “$”', 4],
    ['"abc', 'closing quote', 0],
    ['price * 2', 'No column “price”', 0],
    ['foo(1)', 'no function “foo”', 0],
    ['if(1, 2)', 'needs 3 values', 0],
    ['constructor(1)', 'no function', 0],
  ])('explains what is wrong with %j', (source, message, at) => {
    const error = problem(source);
    expect(error.message).toContain(message);
    expect(error.at).toBe(at);
  });
});
