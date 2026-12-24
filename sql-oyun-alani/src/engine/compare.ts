import type { Row, SqlValue } from './types';

interface Table {
  columns: string[];
  rows: Row[];
}

const isNumber = (value: SqlValue): value is number | bigint => typeof value === 'number' || typeof value === 'bigint';

/** SQLite's own order between types: NULL, numbers, text, blobs. */
const typeRank = (value: SqlValue) => (value === null ? 0 : isNumber(value) ? 1 : typeof value === 'string' ? 2 : 3);

export function compareValues(a: SqlValue, b: SqlValue): number {
  const rank = typeRank(a) - typeRank(b);
  if (rank !== 0) return rank;
  if (a === null || b === null) return 0;
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
    return a.length - b.length;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Numbers match to the cent, so ROUND(x, 2) is optional in an answer. */
function sameValue(a: SqlValue, b: SqlValue): boolean {
  if (isNumber(a) && isNumber(b)) return Math.abs(Number(a) - Number(b)) < 0.00501;
  return compareValues(a, b) === 0;
}

const compareRows = (a: Row, b: Row) => {
  for (let i = 0; i < a.length; i++) {
    if (sameValue(a[i]!, b[i]!)) continue;
    return compareValues(a[i]!, b[i]!);
  }
  return 0;
};

const plural = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** Compares an answer with the expected result and says what is different, without giving the answer away. */
export function compareResults(expected: Table, actual: Table, ordered: boolean): { pass: boolean; message: string } {
  if (actual.columns.length !== expected.columns.length) {
    return { pass: false, message: `Expected ${plural(expected.columns.length, 'column')}, your query returns ${actual.columns.length}.` };
  }
  if (actual.rows.length !== expected.rows.length) {
    return { pass: false, message: `Expected ${plural(expected.rows.length, 'row')}, your query returns ${actual.rows.length.toLocaleString('en-US')}.` };
  }
  const sameSequence = (a: Row[], b: Row[]) => a.findIndex((row, i) => compareRows(row, b[i]!) !== 0);
  const firstDifference = sameSequence(expected.rows, actual.rows);
  if (firstDifference < 0) return { pass: true, message: `Correct. All ${plural(expected.rows.length, 'row')} match.` };

  const sameSet = sameSequence(expected.rows.toSorted(compareRows), actual.rows.toSorted(compareRows)) < 0;
  if (sameSet) {
    return ordered
      ? { pass: false, message: `The rows are right but the order is not. It first differs at row ${firstDifference + 1}.` }
      : { pass: true, message: `Correct. All ${plural(expected.rows.length, 'row')} match.` };
  }
  const column = expected.columns.findIndex((_, c) =>
    sameSequence(expected.rows.map((r) => [r[c]!]).toSorted(compareRows), actual.rows.map((r) => [r[c]!]).toSorted(compareRows)) >= 0,
  );
  return {
    pass: false,
    message: column < 0
      ? 'The right values, but combined into the wrong rows. Check the join.'
      : `The number of rows is right, but the values in column ${column + 1} (${actual.columns[column]}) are not.`,
  };
}
