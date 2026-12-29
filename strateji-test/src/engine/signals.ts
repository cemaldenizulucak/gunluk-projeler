import type { GetLine } from './indicators';
import type { Op, RuleSet } from './types';

/** Averages carry rounding errors around the 15th digit. Those must not count as a cross. */
const above = (a: number, b: number) => a - b > 1e-9 * Math.max(Math.abs(a), Math.abs(b));

function holds(a: Float64Array, op: Op, b: Float64Array, i: number): boolean {
  if (op === 'below' || op === 'crossesBelow') return holds(b, op === 'below' ? 'above' : 'crossesAbove', a, i);
  if (!above(a[i]!, b[i]!)) return false;
  if (op === 'above') return true;
  if (i === 0 || Number.isNaN(a[i - 1]!) || Number.isNaN(b[i - 1]!)) return false;
  return !above(a[i - 1]!, b[i - 1]!);
}

/** 1 on every bar whose close satisfies the rules. No rules means never. */
export function signals(set: RuleSet, line: GetLine, count: number): Uint8Array {
  const out = new Uint8Array(count);
  if (!set.rules.length) return out;
  const parts = set.rules.map((r) => ({ a: line(r.left), op: r.op, b: line(r.right) }));
  for (let i = 0; i < count; i++) {
    const test = (p: (typeof parts)[number]) => holds(p.a, p.op, p.b, i);
    out[i] = Number(set.match === 'all' ? parts.every(test) : parts.some(test));
  }
  return out;
}
