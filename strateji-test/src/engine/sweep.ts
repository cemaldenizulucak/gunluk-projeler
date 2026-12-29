import { backtest } from './backtest';
import { indicatorCache, KINDS, operandLabel } from './indicators';
import type { Candles, Op, Rule, Setup, Stats } from './types';

export const OP_LABEL: Record<Op, string> = {
  above: 'is above', below: 'is below', crossesAbove: 'crosses above', crossesBelow: 'crosses below',
};
export const ruleLabel = (r: Rule) => `${operandLabel(r.left)} ${OP_LABEL[r.op]} ${operandLabel(r.right)}`;

type Place = 'stop' | 'target' | { set: 'entry' | 'exit'; rule: number; side: 'left' | 'right'; arg: number };
export interface Param { id: string; label: string; value: number; min: number; max: number; whole: boolean; places: Place[] }

/**
 * Lists the settings that can be swept. A setting that appears in several rules with the same value
 * (SMA 20 in the entry and in the exit) is one parameter, so the rules stay in step.
 */
export function listParams(setup: Setup): Param[] {
  const found = new Map<string, Param>();
  for (const set of ['entry', 'exit'] as const) {
    setup[set].rules.forEach((rule, index) => {
      for (const side of ['left', 'right'] as const) {
        const { kind, args } = rule[side];
        const info = KINDS[kind];
        info.args.forEach((spec, arg) => {
          const place: Place = { set, rule: index, side, arg };
          const value = args[arg]!;
          const id = kind === 'number' ? `${set}.${index}.${side}` : `${info.family ?? kind}.${arg}.${value}`;
          const known = found.get(id);
          if (known) known.places.push(place);
          else {
            const label = kind === 'number'
              ? `${ruleLabel(rule)}`
              : `${info.family === 'bb' ? 'Bollinger ' : info.family === 'macd' ? 'MACD ' : info.label}${info.family ? spec.name.toLowerCase() : ''} (now ${value})`;
            found.set(id, { id, label, value, min: spec.min, max: spec.max, whole: spec.whole, places: [place] });
          }
        });
      }
    });
  }
  for (const key of ['stop', 'target'] as const) {
    const value = setup[key];
    if (value !== null) found.set(key, { id: key, label: key === 'stop' ? 'Stop loss, percent' : 'Take profit, percent', value, min: 0.1, max: 99, whole: false, places: [key] });
  }
  return [...found.values()];
}

export function withParams(setup: Setup, changes: [Param, number][]): Setup {
  const next = structuredClone(setup);
  for (const [param, value] of changes) {
    for (const place of param.places) {
      if (typeof place === 'string') next[place] = value;
      else next[place.set].rules[place.rule]![place.side].args[place.arg] = value;
    }
  }
  return next;
}

export interface Axis { param: Param; values: number[] }
export const MAX_RUNS = 400;

/** Evenly spaced values from `from` to `to`. Rounding keeps 0.1 + 0.2 from becoming 0.30000000000000004. */
export function steps(from: number, to: number, step: number): number[] {
  if (!(step > 0) || !(to >= from)) return [];
  const count = Math.min(MAX_RUNS + 1, Math.floor((to - from) / step + 1e-9) + 1);
  return Array.from({ length: count }, (_, i) => Number((from + i * step).toFixed(6)));
}

/** A range around the current value, for the first look. */
export function suggestRange({ value, min, max, whole }: Param) {
  const step = whole ? Math.max(1, Math.round(value / 8)) : Number(Math.max(0.1, Math.abs(value) / 8).toPrecision(1));
  const from = Math.max(min, value - 5 * step);
  return { from: Number(from.toFixed(6)), to: Number(Math.min(max, from + 11 * step).toFixed(6)), step };
}

export interface Cell { x: number; y: number | null; first: Stats; last: Stats }
export interface SweepJob { candles: Candles; setup: Setup; x: Axis; y: Axis | null }

/** The settings are chosen on the first 70% of the bars and checked on the rest. */
export const splitAt = (bars: number) => Math.floor(bars * 0.7);

/** One pair of tests per step, so the caller can report progress in between. */
export function* sweep({ candles, setup, x, y }: SweepJob): Generator<Cell> {
  const line = indicatorCache(candles);
  const total = candles.time.length;
  const split = splitAt(total);
  for (const yValue of y ? y.values : [null]) {
    for (const xValue of x.values) {
      const changes: [Param, number][] = [[x.param, xValue]];
      if (y && yValue !== null) changes.push([y.param, yValue]);
      const variant = withParams(setup, changes);
      yield {
        x: xValue,
        y: yValue,
        first: backtest(candles, variant, { from: 0, to: split }, line).stats,
        last: backtest(candles, variant, { from: split, to: total }, line).stats,
      };
    }
  }
}

export type Metric = 'totalReturn' | 'sharpe' | 'maxDrawdown';
/** Higher is better for every metric. */
export const score = (s: Stats, metric: Metric) => (metric === 'maxDrawdown' ? -s.maxDrawdown : (s[metric] ?? -Infinity));

/** Fewer trades than this say little about a rule, so such a cell can't win. */
export const MIN_TRADES = 5;

export function rank(cells: Cell[], metric: Metric) {
  const best = cells.filter((c) => c.first.trades >= MIN_TRADES).sort((a, b) => score(b.first, metric) - score(a.first, metric));
  const placeLater = (cell: Cell) => 1 + cells.filter((c) => score(c.last, metric) > score(cell.last, metric)).length;
  return { best, placeLater };
}
