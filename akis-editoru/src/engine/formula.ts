import { FlowError, formatCell, type Cell } from './values';

/**
 * A small formula language for the "Add column" node: `qty * (price - cost)`, `if(rain > 1, "wet", "dry")`.
 * A formula is parsed once into a tree, then compiled into a function that runs for every row.
 */
type Token = { kind: 'number' | 'string' | 'name' | 'column' | 'op' | 'end'; text: string; at: number };

export type Formula =
  | { kind: 'literal'; value: Cell }
  | { kind: 'column'; name: string; at: number }
  | { kind: 'unary'; op: '-' | 'not'; value: Formula }
  | { kind: 'binary'; op: string; left: Formula; right: Formula }
  | { kind: 'call'; name: string; args: Formula[] };

export class FormulaError extends FlowError {
  constructor(message: string, readonly at: number) {
    super(message);
  }
}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"([^"]*)"|\[([^\]]+)\]|([\p{L}_][\p{L}\p{N}_]*)|(<=|>=|<>|!=|[-+*/%&=<>(),]))/uy;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  while (source.slice(TOKEN.lastIndex).trim() !== '') {
    const start = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match) {
      const at = start + source.slice(start).search(/\S/);
      const char = source[at] ?? '';
      if (char === '"') throw new FormulaError('A text is missing its closing quote', at);
      if (char === '[') throw new FormulaError('A column name is missing its closing ]', at);
      throw new FormulaError(`Unexpected “${char}”`, at);
    }
    const [whole, number, string, column, name, op] = match;
    const at = start + whole.search(/\S/);
    if (number !== undefined) tokens.push({ kind: 'number', text: number, at });
    else if (string !== undefined) tokens.push({ kind: 'string', text: string, at });
    else if (column !== undefined) tokens.push({ kind: 'column', text: column, at });
    else if (name !== undefined) tokens.push({ kind: 'name', text: name, at });
    else tokens.push({ kind: 'op', text: op === '!=' ? '<>' : (op ?? ''), at });
  }
  tokens.push({ kind: 'end', text: '', at: source.length });
  return tokens;
}

const POWER: Record<string, number> = { or: 1, and: 2, '=': 3, '<>': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '&': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };

const toNumber = (cell: Cell): number | null => (typeof cell === 'number' ? cell : null);
const numeric = (fn: (value: number) => number) => (args: Cell[]) => {
  const value = toNumber(args[0] ?? null);
  return value === null ? null : finite(fn(value));
};
const finite = (value: number): number | null => (Number.isFinite(value) ? value : null);
const datePart = (part: 1 | 2 | 3) => (args: Cell[]) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(args[0] ?? ''));
  return match ? Number(match[part]) : null;
};

interface FunctionDef {
  min: number;
  max: number;
  run: (args: Cell[]) => Cell;
}

export const FUNCTIONS: Record<string, FunctionDef> = {
  round: {
    min: 1,
    max: 2,
    run: ([value = null, digits = 0]) => {
      const number = toNumber(value);
      if (number === null) return null;
      const factor = 10 ** (toNumber(digits) ?? 0);
      return finite(Math.round((number + Math.sign(number) * Number.EPSILON) * factor) / factor);
    },
  },
  abs: { min: 1, max: 1, run: numeric(Math.abs) },
  floor: { min: 1, max: 1, run: numeric(Math.floor) },
  sqrt: { min: 1, max: 1, run: numeric(Math.sqrt) },
  min: { min: 1, max: 9, run: (args) => pickNumber(args, Math.min) },
  max: { min: 1, max: 9, run: (args) => pickNumber(args, Math.max) },
  // `if` is compiled separately so that only the chosen branch runs.
  if: { min: 3, max: 3, run: () => null },
  upper: { min: 1, max: 1, run: ([value = null]) => formatText(value).toUpperCase() },
  lower: { min: 1, max: 1, run: ([value = null]) => formatText(value).toLowerCase() },
  length: { min: 1, max: 1, run: ([value = null]) => formatText(value).length },
  year: { min: 1, max: 1, run: datePart(1) },
  month: { min: 1, max: 1, run: datePart(2) },
  day: { min: 1, max: 1, run: datePart(3) },
};

function pickNumber(args: Cell[], pick: (...values: number[]) => number): number | null {
  const numbers = args.filter((arg): arg is number => typeof arg === 'number');
  return numbers.length === 0 ? null : pick(...numbers);
}

/** Text for joining: numbers without thousands separators. */
const formatText = (cell: Cell): string => (typeof cell === 'number' ? String(cell) : formatCell(cell));

export function parseFormula(source: string): Formula {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position]!;
  const next = () => tokens[position++]!;
  const expect = (text: string) => {
    const token = next();
    if (token.kind !== 'op' || token.text !== text) throw new FormulaError(token.kind === 'end' ? `Missing “${text}” at the end` : `Expected “${text}” before “${token.text}”`, token.at);
  };
  const operator = (): string | null => {
    const token = peek();
    const text = token.kind === 'op' ? token.text : token.kind === 'name' ? token.text.toLowerCase() : '';
    return Object.hasOwn(POWER, text) ? text : null;
  };

  const expression = (minPower: number): Formula => {
    let left = prefix();
    for (let op = operator(); op !== null && POWER[op]! > minPower; op = operator()) {
      next();
      left = { kind: 'binary', op, left, right: expression(POWER[op]!) };
    }
    return left;
  };

  const prefix = (): Formula => {
    const token = next();
    if (token.kind === 'number') return { kind: 'literal', value: Number(token.text) };
    if (token.kind === 'string') return { kind: 'literal', value: token.text };
    if (token.kind === 'column') return { kind: 'column', name: token.text.trim(), at: token.at };
    if (token.kind === 'op' && token.text === '-') return { kind: 'unary', op: '-', value: expression(6) };
    if (token.kind === 'op' && token.text === '(') {
      const inner = expression(0);
      expect(')');
      return inner;
    }
    if (token.kind === 'name') {
      const name = token.text.toLowerCase();
      if (peek().kind === 'op' && peek().text === '(' && name !== 'not') return call(name, token);
      if (name === 'not') return { kind: 'unary', op: 'not', value: expression(2) };
      if (name === 'true' || name === 'false') return { kind: 'literal', value: name === 'true' };
      return { kind: 'column', name: token.text, at: token.at };
    }
    throw new FormulaError(token.kind === 'end' ? 'The formula ends too early' : `Unexpected “${token.text}”`, token.at);
  };

  const call = (name: string, token: Token): Formula => {
    const def = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
    if (!def) throw new FormulaError(`There is no function “${token.text}”`, token.at);
    expect('(');
    const args: Formula[] = [];
    if (peek().text !== ')' || peek().kind !== 'op') {
      args.push(expression(0));
      while (peek().kind === 'op' && peek().text === ',') {
        next();
        args.push(expression(0));
      }
    }
    expect(')');
    if (args.length < def.min || args.length > def.max) {
      const count = def.min === def.max ? `${def.min}` : `${def.min} to ${def.max}`;
      throw new FormulaError(`${name}() needs ${count} ${def.max === 1 ? 'value' : 'values'}`, token.at);
    }
    return { kind: 'call', name, args };
  };

  if (peek().kind === 'end') throw new FormulaError('Write a formula', 0);
  const tree = expression(0);
  if (peek().kind !== 'end') throw new FormulaError(`Unexpected “${peek().text}”`, peek().at);
  return tree;
}

type RowFn = (row: readonly Cell[]) => Cell;

const truthy = (cell: Cell): boolean => cell !== null && cell !== false && cell !== 0 && cell !== '';

function compareWith(op: string, a: Cell, b: Cell): Cell {
  if (op === '=') return a === b;
  if (op === '<>') return a !== b;
  if (a === null || b === null || typeof a !== typeof b) return null;
  if (op === '<') return a < b;
  if (op === '>') return a > b;
  return op === '<=' ? a <= b : a >= b;
}

function calculate(op: string, a: Cell, b: Cell): Cell {
  if (typeof a !== 'number' || typeof b !== 'number') return null;
  if (op === '+') return finite(a + b);
  if (op === '-') return finite(a - b);
  if (op === '*') return finite(a * b);
  return finite(op === '/' ? a / b : a % b);
}

/** Turns the tree into nested functions. Column names are looked up here, once, not for every row. */
export function compileFormula(formula: Formula, columns: readonly string[]): RowFn {
  switch (formula.kind) {
    case 'literal':
      return () => formula.value;
    case 'column': {
      let index = columns.indexOf(formula.name);
      if (index < 0) index = columns.findIndex((column) => column.toLowerCase() === formula.name.toLowerCase());
      if (index < 0) throw new FormulaError(`No column “${formula.name}” in the input`, formula.at);
      return (row) => row[index] ?? null;
    }
    case 'unary': {
      const value = compileFormula(formula.value, columns);
      return formula.op === 'not' ? (row) => !truthy(value(row)) : (row) => calculate('-', 0, value(row));
    }
    case 'binary': {
      const left = compileFormula(formula.left, columns);
      const right = compileFormula(formula.right, columns);
      const { op } = formula;
      if (op === 'and') return (row) => truthy(left(row)) && truthy(right(row));
      if (op === 'or') return (row) => truthy(left(row)) || truthy(right(row));
      if (op === '&') return (row) => formatText(left(row)) + formatText(right(row));
      if (POWER[op] === 3) return (row) => compareWith(op, left(row), right(row));
      return (row) => calculate(op, left(row), right(row));
    }
    case 'call': {
      const args = formula.args.map((arg) => compileFormula(arg, columns));
      if (formula.name === 'if') return (row) => (truthy(args[0]!(row)) ? args[1]!(row) : args[2]!(row));
      const { run } = FUNCTIONS[formula.name]!;
      return (row) => run(args.map((arg) => arg(row)));
    }
  }
}
