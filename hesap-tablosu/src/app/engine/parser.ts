import { inSheet, parseRef, rectOf, type Rect } from './address';
import { syntaxError, tokenize, type Token } from './tokenizer';
import { CellError, type ErrorCode } from './values';

export type BinaryOp = '+' | '-' | '*' | '/' | '^' | '&' | '=' | '<>' | '<' | '>' | '<=' | '>=';

export type Node =
  | { type: 'value'; value: number | string | boolean | null | CellError }
  | { type: 'ref'; r: number; c: number }
  | { type: 'range'; rect: Rect }
  | { type: 'unary'; op: '-' | '+' | '%'; arg: Node }
  | { type: 'binary'; op: BinaryOp; left: Node; right: Node }
  | { type: 'call'; name: string; args: Node[] };

/** Binding power of each operator. All are left-associative, as in other spreadsheets. */
const POWER: Record<string, number> = {
  '=': 1,
  '<>': 1,
  '<': 1,
  '>': 1,
  '<=': 1,
  '>=': 1,
  '&': 2,
  '+': 3,
  '-': 3,
  '*': 4,
  '/': 4,
  '^': 5,
};
/** Unary minus binds tighter than "^", so =-2^2 is 4 (the spreadsheet convention). */
const UNARY_POWER = 6;
const MAX_DEPTH = 100;

/** Pratt parser: turns formula text (without "=") into a syntax tree. Throws a CellError on bad syntax. */
export function parseFormula(source: string): Node {
  const tokens = tokenize(source).filter((t) => t.kind !== 'space');
  let pos = 0;
  let depth = 0;

  const peek = (): Token | undefined => tokens[pos];
  const isOp = (text: string): boolean => peek()?.kind === 'op' && peek()?.text === text;
  const isSeparator = (): boolean => isOp(',') || isOp(';');

  function expect(op: string, message: string): void {
    if (!isOp(op)) throw syntaxError(message);
    pos++;
  }

  function expression(minPower: number): Node {
    if (++depth > MAX_DEPTH) throw syntaxError('The formula is nested too deeply');
    let left = operand();
    for (;;) {
      const t = peek();
      if (t?.kind !== 'op') break;
      if (t.text === '%') {
        pos++;
        left = { type: 'unary', op: '%', arg: left };
        continue;
      }
      const power = POWER[t.text];
      if (!power || power <= minPower) break;
      pos++;
      left = { type: 'binary', op: t.text as BinaryOp, left, right: expression(power) };
    }
    depth--;
    return left;
  }

  function operand(): Node {
    const t = tokens[pos++];
    if (!t) throw syntaxError('The formula ends too early');
    switch (t.kind) {
      case 'number':
        return { type: 'value', value: Number(t.text) };
      case 'string':
        return { type: 'value', value: t.text.slice(1, -1).replace(/""/g, '"') };
      case 'error':
        return { type: 'value', value: new CellError(t.text as ErrorCode) };
      case 'ref':
        return reference(t);
      case 'name':
        return name(t);
      case 'op':
        if (t.text === '-' || t.text === '+')
          return { type: 'unary', op: t.text, arg: expression(UNARY_POWER) };
        if (t.text === '(') {
          const inner = expression(0);
          expect(')', 'Missing closing bracket');
          return inner;
        }
        throw syntaxError(`Unexpected "${t.text}"`);
      default:
        throw syntaxError(
          t.text.startsWith('"') ? 'Missing closing quote' : `Unexpected "${t.text}"`,
        );
    }
  }

  function reference(t: Token): Node {
    const a = parseRef(t.text)!;
    if (isOp(':')) {
      pos++;
      const next = tokens[pos++];
      const b = next?.kind === 'ref' ? parseRef(next.text) : null;
      if (!b) throw syntaxError('A range needs a cell on both sides of ":"');
      if (!inSheet(a.r, a.c) || !inSheet(b.r, b.c))
        return { type: 'value', value: new CellError('#REF!') };
      return { type: 'range', rect: rectOf(a.r, a.c, b.r, b.c) };
    }
    if (!inSheet(a.r, a.c)) return { type: 'value', value: new CellError('#REF!') };
    return { type: 'ref', r: a.r, c: a.c };
  }

  function name(t: Token): Node {
    const upper = t.text.toUpperCase();
    if (!isOp('(')) {
      if (upper === 'TRUE' || upper === 'FALSE') return { type: 'value', value: upper === 'TRUE' };
      return {
        type: 'value',
        value: new CellError('#NAME?', `Unknown name "${t.text}". Text needs "quotes".`),
      };
    }
    pos++;
    const args: Node[] = [];
    if (!isOp(')')) {
      for (;;) {
        // An omitted argument, as in =IF(A1,,2), counts as empty.
        args.push(isSeparator() || isOp(')') ? { type: 'value', value: null } : expression(0));
        if (!isSeparator()) break;
        pos++;
      }
    }
    expect(')', `Missing closing bracket after ${upper}(`);
    return { type: 'call', name: upper, args };
  }

  const tree = expression(0);
  const rest = peek();
  if (rest) throw syntaxError(`Unexpected "${rest.text}"`);
  return tree;
}

export interface Dependencies {
  cells: { r: number; c: number }[];
  ranges: Rect[];
}

/** Every cell and range the formula mentions, whether or not a branch such as IF ends up using it. */
export function dependenciesOf(
  node: Node,
  found: Dependencies = { cells: [], ranges: [] },
): Dependencies {
  switch (node.type) {
    case 'ref':
      found.cells.push({ r: node.r, c: node.c });
      break;
    case 'range':
      found.ranges.push(node.rect);
      break;
    case 'unary':
      dependenciesOf(node.arg, found);
      break;
    case 'binary':
      dependenciesOf(node.left, found);
      dependenciesOf(node.right, found);
      break;
    case 'call':
      for (const arg of node.args) dependenciesOf(arg, found);
      break;
  }
  return found;
}
