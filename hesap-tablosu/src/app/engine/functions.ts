import type { Node } from './parser';
import {
  CellError,
  compareValues,
  isMatrix,
  parseNumber,
  toBool,
  toNumber,
  toText,
  type Matrix,
  type Scalar,
} from './values';

/** What a function may ask of the evaluator. Arguments arrive unevaluated, so IF can skip a branch. */
export interface Evaluator {
  value(node: Node): Scalar | Matrix;
  scalar(node: Node): Scalar;
}

export interface FunctionSpec {
  /** Signature shown while typing. */
  args: string;
  help: string;
  min: number;
  max: number;
  run(args: Node[], ev: Evaluator): Scalar;
}

const num = (ev: Evaluator, node: Node): number => toNumber(ev.scalar(node));
const text = (ev: Evaluator, node: Node): string => toText(ev.scalar(node));

function matrix(ev: Evaluator, node: Node): Matrix {
  const v = ev.value(node);
  return isMatrix(v) ? v : { rows: 1, cols: 1, values: [v] };
}

/** Numbers from all arguments. Text and blanks inside ranges are ignored; errors are passed on. */
function numbers(args: Node[], ev: Evaluator): number[] {
  const out: number[] = [];
  for (const arg of args) {
    const v = ev.value(arg);
    if (isMatrix(v)) collect(v.values, out);
    else if (arg.type === 'ref') collect([v], out);
    else out.push(toNumber(v));
  }
  return out;
}

function collect(values: Scalar[], out: number[]): void {
  for (const x of values) {
    if (x instanceof CellError) throw x;
    if (typeof x === 'number') out.push(x);
  }
}

function finite(n: number): number {
  if (!Number.isFinite(n)) throw new CellError('#NUM!');
  return n;
}

const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

/** 0 for an empty list, as in other spreadsheets. */
const extreme = (list: number[], pick: (a: number, b: number) => number): number =>
  list.length ? list.reduce((a, b) => pick(a, b)) : 0;

function average(list: number[]): number {
  if (!list.length) throw new CellError('#DIV/0!', 'There are no numbers to average');
  return sum(list) / list.length;
}

/** Shifts by powers of ten through the decimal text, so ROUND(1.005, 2) is 1.01. */
function roundWith(fn: (n: number) => number, value: number, digits: number): number {
  const d = Math.trunc(digits);
  const shift = (n: number, by: number): number => {
    const [m, e = '0'] = String(n).split('e');
    return Number(`${m}e${Number(e) + by}`);
  };
  const abs = shift(fn(shift(Math.abs(value), d)), -d);
  return finite(value < 0 ? -abs : abs) || 0;
}

/** Builds a test from a criterion such as 5, "food", ">=10", "<>done" or "a*". */
export function criterion(rule: Scalar): (v: Scalar) => boolean {
  if (rule instanceof CellError) throw rule;
  const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(toText(rule))!;
  const op = m[1] ?? '=';
  const n = parseNumber(m[2]);
  const target: Scalar = n ?? m[2];
  if (op === '=' || op === '<>') {
    const matches = equality(target);
    return op === '=' ? matches : (v) => !matches(v);
  }
  return (v) => {
    if (v === null || v instanceof CellError || typeof v !== typeof target) return false;
    const c = compareValues(v, target);
    return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0;
  };
}

function equality(target: number | string): (v: Scalar) => boolean {
  if (typeof target === 'number')
    return (v) => typeof v === 'number' && compareValues(v, target) === 0;
  if (target === '') return (v) => v === null || v === '';
  const pattern = target
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*+/g, '[\\s\\S]*')
    .replace(/\?/g, '[\\s\\S]');
  const re = new RegExp(`^${pattern}$`, 'i');
  return (v) => v !== null && !(v instanceof CellError) && re.test(toText(v));
}

/** Shared by SUMIF and AVERAGEIF: numbers whose matching test cell passes. */
function conditional(args: Node[], ev: Evaluator): number[] {
  const tested = matrix(ev, args[0]);
  const values = args[2] ? matrix(ev, args[2]) : tested;
  if (tested.values.length !== values.values.length) {
    throw new CellError('#VALUE!', 'Both ranges must have the same size');
  }
  const test = criterion(ev.scalar(args[1]));
  const out: number[] = [];
  collect(
    values.values.filter((_, i) => test(tested.values[i])),
    out,
  );
  return out;
}

/** Position of a value: exact, or the last one that is not greater (the list must be ascending). */
function position(list: Scalar[], wanted: Scalar, exact: boolean): number {
  if (wanted instanceof CellError) throw wanted;
  let best = -1;
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (v === null || v instanceof CellError || (wanted !== null && typeof v !== typeof wanted))
      continue;
    const c = compareValues(v, wanted);
    if (exact ? c === 0 : c <= 0) {
      best = i;
      if (exact) break;
    } else if (!exact) break;
  }
  if (best < 0) throw new CellError('#N/A', `No match for "${toText(wanted)}"`);
  return best;
}

function cellAt(m: Matrix, row: number, col: number): Scalar {
  if (row < 1 || col < 1 || row > m.rows || col > m.cols) {
    throw new CellError('#REF!', 'The position is outside the range');
  }
  return m.values[(row - 1) * m.cols + col - 1];
}

const MANY = 255;

export const FUNCTIONS: Record<string, FunctionSpec> = {
  SUM: {
    args: 'number, …',
    help: 'Adds numbers',
    min: 1,
    max: MANY,
    run: (a, ev) => sum(numbers(a, ev)),
  },
  AVERAGE: {
    args: 'number, …',
    help: 'Mean of the numbers',
    min: 1,
    max: MANY,
    run: (a, ev) => average(numbers(a, ev)),
  },
  MIN: {
    args: 'number, …',
    help: 'Smallest number',
    min: 1,
    max: MANY,
    run: (a, ev) => extreme(numbers(a, ev), Math.min),
  },
  MAX: {
    args: 'number, …',
    help: 'Largest number',
    min: 1,
    max: MANY,
    run: (a, ev) => extreme(numbers(a, ev), Math.max),
  },
  MEDIAN: {
    args: 'number, …',
    help: 'Middle number',
    min: 1,
    max: MANY,
    run: (a, ev) => {
      const list = numbers(a, ev).sort((x, y) => x - y);
      if (!list.length) throw new CellError('#NUM!', 'There are no numbers');
      const mid = list.length >> 1;
      return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
    },
  },
  STDEV: {
    args: 'number, …',
    help: 'Standard deviation of a sample',
    min: 1,
    max: MANY,
    run: (a, ev) => {
      const list = numbers(a, ev);
      if (list.length < 2) throw new CellError('#DIV/0!', 'STDEV needs at least two numbers');
      const mean = average(list);
      return Math.sqrt(sum(list.map((n) => (n - mean) ** 2)) / (list.length - 1));
    },
  },
  PRODUCT: {
    args: 'number, …',
    help: 'Multiplies numbers',
    min: 1,
    max: MANY,
    run: (a, ev) => finite(numbers(a, ev).reduce((x, y) => x * y, 1)),
  },
  COUNT: {
    args: 'value, …',
    help: 'How many cells hold a number',
    min: 1,
    max: MANY,
    run: (a, ev) =>
      a.flatMap((n) => matrix(ev, n).values).filter((v) => typeof v === 'number').length,
  },
  COUNTA: {
    args: 'value, …',
    help: 'How many cells are not empty',
    min: 1,
    max: MANY,
    run: (a, ev) => a.flatMap((n) => matrix(ev, n).values).filter((v) => v !== null).length,
  },
  COUNTIF: {
    args: 'range, criterion',
    help: 'Counts cells that pass a test, e.g. ">10"',
    min: 2,
    max: 2,
    run: (a, ev) => matrix(ev, a[0]).values.filter(criterion(ev.scalar(a[1]))).length,
  },
  SUMIF: {
    args: 'range, criterion, [sum_range]',
    help: 'Adds cells that pass a test',
    min: 2,
    max: 3,
    run: (a, ev) => sum(conditional(a, ev)),
  },
  AVERAGEIF: {
    args: 'range, criterion, [average_range]',
    help: 'Mean of cells that pass a test',
    min: 2,
    max: 3,
    run: (a, ev) => average(conditional(a, ev)),
  },

  ROUND: {
    args: 'number, [digits]',
    help: 'Rounds to a number of decimals',
    min: 1,
    max: 2,
    run: (a, ev) => roundWith(Math.round, num(ev, a[0]), a[1] ? num(ev, a[1]) : 0),
  },
  ROUNDUP: {
    args: 'number, [digits]',
    help: 'Rounds away from zero',
    min: 1,
    max: 2,
    run: (a, ev) => roundWith(Math.ceil, num(ev, a[0]), a[1] ? num(ev, a[1]) : 0),
  },
  ROUNDDOWN: {
    args: 'number, [digits]',
    help: 'Rounds towards zero',
    min: 1,
    max: 2,
    run: (a, ev) => roundWith(Math.floor, num(ev, a[0]), a[1] ? num(ev, a[1]) : 0),
  },
  INT: {
    args: 'number',
    help: 'Rounds down to a whole number',
    min: 1,
    max: 1,
    run: (a, ev) => Math.floor(num(ev, a[0])),
  },
  ABS: {
    args: 'number',
    help: 'Removes the sign',
    min: 1,
    max: 1,
    run: (a, ev) => Math.abs(num(ev, a[0])),
  },
  MOD: {
    args: 'number, divisor',
    help: 'Remainder, with the sign of the divisor',
    min: 2,
    max: 2,
    run: (a, ev) => {
      const n = num(ev, a[0]);
      const d = num(ev, a[1]);
      if (d === 0) throw new CellError('#DIV/0!');
      return n - d * Math.floor(n / d);
    },
  },
  POWER: {
    args: 'number, power',
    help: 'Raises to a power',
    min: 2,
    max: 2,
    run: (a, ev) => finite(num(ev, a[0]) ** num(ev, a[1])),
  },
  SQRT: {
    args: 'number',
    help: 'Square root',
    min: 1,
    max: 1,
    run: (a, ev) => finite(Math.sqrt(num(ev, a[0]))),
  },
  PI: { args: '', help: '3.14159…', min: 0, max: 0, run: () => Math.PI },
  PMT: {
    args: 'rate, periods, amount',
    help: 'Payment per period for a loan (negative: money you pay)',
    min: 3,
    max: 3,
    run: (a, ev) => {
      const rate = num(ev, a[0]);
      const periods = num(ev, a[1]);
      const amount = num(ev, a[2]);
      if (periods === 0) throw new CellError('#NUM!', 'The number of periods cannot be 0');
      return finite(
        rate === 0 ? -amount / periods : (-amount * rate) / (1 - (1 + rate) ** -periods),
      );
    },
  },

  IF: {
    args: 'test, then, [else]',
    help: 'Picks one of two values',
    min: 2,
    max: 3,
    run: (a, ev) => (toBool(ev.scalar(a[0])) ? ev.scalar(a[1]) : a[2] ? ev.scalar(a[2]) : false),
  },
  IFERROR: {
    args: 'value, if_error',
    help: 'Replaces an error with something else',
    min: 2,
    max: 2,
    run: (a, ev) => {
      try {
        const v = ev.scalar(a[0]);
        if (!(v instanceof CellError)) return v;
      } catch (e) {
        if (!(e instanceof CellError)) throw e;
      }
      return ev.scalar(a[1]);
    },
  },
  AND: {
    args: 'test, …',
    help: 'TRUE when every test is true',
    min: 1,
    max: MANY,
    run: (a, ev) => tests(a, ev).every(Boolean),
  },
  OR: {
    args: 'test, …',
    help: 'TRUE when any test is true',
    min: 1,
    max: MANY,
    run: (a, ev) => tests(a, ev).some(Boolean),
  },
  NOT: {
    args: 'test',
    help: 'Reverses TRUE and FALSE',
    min: 1,
    max: 1,
    run: (a, ev) => !toBool(ev.scalar(a[0])),
  },

  VLOOKUP: {
    args: 'value, table, column, [approximate]',
    help: 'Finds a row by its first column. Exact match unless the last argument is TRUE',
    min: 3,
    max: 4,
    run: (a, ev) => {
      const table = matrix(ev, a[1]);
      const first = Array.from({ length: table.rows }, (_, r) => table.values[r * table.cols]);
      const row = position(first, ev.scalar(a[0]), !(a[3] && toBool(ev.scalar(a[3]))));
      return cellAt(table, row + 1, Math.trunc(num(ev, a[2])));
    },
  },
  MATCH: {
    args: 'value, range, [approximate]',
    help: 'Position of a value in a list. Exact match unless the last argument is TRUE',
    min: 2,
    max: 3,
    run: (a, ev) =>
      position(matrix(ev, a[1]).values, ev.scalar(a[0]), !(a[2] && toBool(ev.scalar(a[2])))) + 1,
  },
  INDEX: {
    args: 'range, row, [column]',
    help: 'Value at a position in a range',
    min: 2,
    max: 3,
    run: (a, ev) => {
      const m = matrix(ev, a[0]);
      const i = Math.trunc(num(ev, a[1]));
      // In a single-row range the one position given is a column.
      if (!a[2] && m.rows === 1) return cellAt(m, 1, i);
      return cellAt(m, i, a[2] ? Math.trunc(num(ev, a[2])) : 1);
    },
  },

  CONCAT: {
    args: 'text, …',
    help: 'Joins text',
    min: 1,
    max: MANY,
    run: (a, ev) =>
      a
        .flatMap((n) => matrix(ev, n).values)
        .map(toText)
        .join(''),
  },
  LEN: {
    args: 'text',
    help: 'Number of characters',
    min: 1,
    max: 1,
    run: (a, ev) => text(ev, a[0]).length,
  },
  UPPER: {
    args: 'text',
    help: 'Capital letters',
    min: 1,
    max: 1,
    run: (a, ev) => text(ev, a[0]).toUpperCase(),
  },
  LOWER: {
    args: 'text',
    help: 'Small letters',
    min: 1,
    max: 1,
    run: (a, ev) => text(ev, a[0]).toLowerCase(),
  },
  TRIM: {
    args: 'text',
    help: 'Removes extra spaces',
    min: 1,
    max: 1,
    run: (a, ev) => text(ev, a[0]).trim().replace(/ +/g, ' '),
  },
  LEFT: {
    args: 'text, [count]',
    help: 'First characters',
    min: 1,
    max: 2,
    run: (a, ev) => text(ev, a[0]).slice(0, count(ev, a[1], 1)),
  },
  RIGHT: {
    args: 'text, [count]',
    help: 'Last characters',
    min: 1,
    max: 2,
    run: (a, ev) => {
      const s = text(ev, a[0]);
      return s.slice(Math.max(0, s.length - count(ev, a[1], 1)));
    },
  },
  MID: {
    args: 'text, start, count',
    help: 'Characters from the middle',
    min: 3,
    max: 3,
    run: (a, ev) => {
      const start = Math.trunc(num(ev, a[1]));
      if (start < 1) throw new CellError('#VALUE!', 'The start position begins at 1');
      return text(ev, a[0]).slice(start - 1, start - 1 + count(ev, a[2], 0));
    },
  },
};

function count(ev: Evaluator, node: Node | undefined, fallback: number): number {
  const n = node ? Math.trunc(num(ev, node)) : fallback;
  if (n < 0) throw new CellError('#VALUE!', 'The count cannot be negative');
  return n;
}

function tests(args: Node[], ev: Evaluator): boolean[] {
  return args.flatMap((n) =>
    matrix(ev, n)
      .values.filter((v) => v !== null && v !== '')
      .map(toBool),
  );
}
