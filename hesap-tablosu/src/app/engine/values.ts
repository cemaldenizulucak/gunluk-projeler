export type ErrorCode =
  '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#N/A' | '#NUM!' | '#CYCLE!' | '#ERROR!';

export const ERROR_CODES: readonly ErrorCode[] = [
  '#DIV/0!',
  '#VALUE!',
  '#REF!',
  '#NAME?',
  '#N/A',
  '#NUM!',
  '#CYCLE!',
  '#ERROR!',
];

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  '#DIV/0!': 'Division by zero',
  '#VALUE!': 'A value has the wrong type',
  '#REF!': 'The formula refers to a cell that does not exist',
  '#NAME?': 'Unknown name',
  '#N/A': 'No match found',
  '#NUM!': 'The result is not a valid number',
  '#CYCLE!': 'The formula depends on itself',
  '#ERROR!': 'The formula cannot be read',
};

/** A cell error. It is both a value (stored in cells) and something a formula can throw. */
export class CellError {
  readonly message: string;
  constructor(
    readonly code: ErrorCode,
    message?: string,
  ) {
    this.message = message ?? DEFAULT_MESSAGE[code];
  }
}

export type Scalar = number | string | boolean | null | CellError;

/** Rectangular block of values, in row order. */
export interface Matrix {
  rows: number;
  cols: number;
  values: Scalar[];
}

export const isMatrix = (v: Scalar | Matrix): v is Matrix =>
  typeof v === 'object' && v !== null && !(v instanceof CellError);

/** Reads what a person types as a number: 12, -1,234.5, 12%, $5. Null when it is not a number. */
export function parseNumber(text: string): number | null {
  const m =
    /^\s*([+-]?)([$€£₺]?)(\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+\.?\d*|\.\d+)(e[+-]?\d+)?(%?)\s*$/i.exec(
      text,
    );
  if (!m) return null;
  const n = Number(m[3].replace(/,/g, '') + (m[4] ?? '')) * (m[1] === '-' ? -1 : 1);
  if (!Number.isFinite(n)) return null;
  return m[5] ? n / 100 : n;
}

export function toNumber(v: Scalar): number {
  if (v instanceof CellError) throw v;
  if (v === null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseNumber(v);
  if (n === null) throw new CellError('#VALUE!', `"${v}" is not a number`);
  return n;
}

export function toText(v: Scalar): string {
  if (v instanceof CellError) throw v;
  if (v === null) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return typeof v === 'number' ? numberText(v) : v;
}

export function toBool(v: Scalar): boolean {
  if (v instanceof CellError) throw v;
  if (typeof v === 'string') {
    if (/^true$/i.test(v)) return true;
    if (/^false$/i.test(v) || v === '') return false;
    throw new CellError('#VALUE!', `"${v}" is not TRUE or FALSE`);
  }
  return !!v;
}

/** Up to 12 significant digits, which hides binary noise such as 0.1 + 0.2. */
export const numberText = (n: number): string => String(Number(n.toPrecision(12)));

/**
 * Orders two values the way spreadsheets do: numbers < text < booleans, text ignores case,
 * and an empty cell equals 0 or "".
 */
export function compareValues(a: Scalar, b: Scalar): number {
  if (a instanceof CellError) throw a;
  if (b instanceof CellError) throw b;
  const blank = (other: Scalar): Scalar =>
    typeof other === 'string' ? '' : typeof other === 'boolean' ? false : 0;
  const x = a ?? blank(b);
  const y = b ?? blank(a);
  const rank = (v: Scalar): number => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
  if (rank(x) !== rank(y)) return rank(x) - rank(y);
  if (typeof x === 'string' && typeof y === 'string') {
    const p = x.toLowerCase();
    const q = y.toLowerCase();
    return p < q ? -1 : p > q ? 1 : 0;
  }
  // Compare at 12 digits so that =0.1+0.2=0.3 is TRUE.
  return Math.sign(Number(Number(x).toPrecision(12)) - Number(Number(y).toPrecision(12)));
}
