import type { Operand, Setup } from '../engine/types';

const o = (kind: Operand['kind'], ...args: number[]): Operand => ({ kind, args });
const base = { cash: 10_000, size: 100, fee: 0.1, slippage: 0.05, stop: null, target: null } as const;

export const PRESETS: { name: string; setup: Setup }[] = [
  {
    name: 'Average cross',
    setup: {
      ...base, direction: 'long',
      entry: { match: 'all', rules: [{ left: o('sma', 20), op: 'crossesAbove', right: o('sma', 50) }] },
      exit: { match: 'any', rules: [{ left: o('sma', 20), op: 'crossesBelow', right: o('sma', 50) }] },
    },
  },
  {
    name: 'Breakout',
    setup: {
      ...base, direction: 'long', stop: 8,
      entry: { match: 'all', rules: [{ left: o('close'), op: 'above', right: o('highest', 20) }] },
      exit: { match: 'any', rules: [{ left: o('close'), op: 'below', right: o('lowest', 10) }] },
    },
  },
  {
    name: 'Dip in an uptrend',
    setup: {
      ...base, direction: 'long', stop: 6,
      entry: {
        match: 'all',
        rules: [
          { left: o('rsi', 14), op: 'crossesBelow', right: o('number', 40) },
          { left: o('close'), op: 'above', right: o('sma', 100) },
        ],
      },
      exit: { match: 'any', rules: [{ left: o('rsi', 14), op: 'above', right: o('number', 60) }] },
    },
  },
  {
    name: 'Short below the band',
    setup: {
      ...base, direction: 'short', stop: 5, target: 10,
      entry: { match: 'all', rules: [{ left: o('close'), op: 'crossesBelow', right: o('bbLower', 20, 2) }] },
      exit: { match: 'any', rules: [{ left: o('close'), op: 'crossesAbove', right: o('ema', 20) }] },
    },
  },
];
