import { keysIn, keyOf } from './address';
import { FUNCTIONS, type Evaluator } from './functions';
import type { BinaryOp, Node } from './parser';
import {
  CellError,
  compareValues,
  isMatrix,
  toNumber,
  toText,
  type Matrix,
  type Scalar,
} from './values';

/** Runs a syntax tree. `read` returns the current value of a cell. Errors come back as values. */
export function evaluate(tree: Node, read: (key: number) => Scalar): Scalar {
  const ev: Evaluator = {
    value(node): Scalar | Matrix {
      switch (node.type) {
        case 'value':
          return node.value;
        case 'ref':
          return read(keyOf(node.r, node.c));
        case 'range': {
          const { r1, c1, r2, c2 } = node.rect;
          return {
            rows: r2 - r1 + 1,
            cols: c2 - c1 + 1,
            values: Array.from(keysIn(node.rect), read),
          };
        }
        case 'unary': {
          const n = toNumber(ev.scalar(node.arg));
          return node.op === '-' ? -n || 0 : node.op === '%' ? n / 100 : n;
        }
        case 'binary':
          return binary(node.op, ev.scalar(node.left), ev.scalar(node.right));
        case 'call': {
          const spec = Object.hasOwn(FUNCTIONS, node.name) ? FUNCTIONS[node.name] : undefined;
          if (!spec) throw new CellError('#NAME?', `There is no function called ${node.name}`);
          if (node.args.length < spec.min || node.args.length > spec.max) {
            throw new CellError('#VALUE!', `Use ${node.name}(${spec.args})`);
          }
          return spec.run(node.args, ev);
        }
      }
    },
    scalar(node): Scalar {
      const v = ev.value(node);
      if (isMatrix(v)) throw new CellError('#VALUE!', 'A range was used where one value is needed');
      return v;
    },
  };

  try {
    // A formula that points at an empty cell shows 0, not nothing.
    return ev.scalar(tree) ?? 0;
  } catch (e) {
    if (e instanceof CellError) return e;
    throw e;
  }
}

function binary(op: BinaryOp, a: Scalar, b: Scalar): Scalar {
  switch (op) {
    case '&':
      return toText(a) + toText(b);
    case '=':
      return compareValues(a, b) === 0;
    case '<>':
      return compareValues(a, b) !== 0;
    case '<':
      return compareValues(a, b) < 0;
    case '>':
      return compareValues(a, b) > 0;
    case '<=':
      return compareValues(a, b) <= 0;
    case '>=':
      return compareValues(a, b) >= 0;
  }
  const x = toNumber(a);
  const y = toNumber(b);
  if (op === '/' && y === 0) throw new CellError('#DIV/0!');
  const n =
    op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : x ** y;
  if (!Number.isFinite(n)) throw new CellError('#NUM!');
  return n;
}
