import { z } from 'zod';
import { COUNTS, INTERVALS, SYMBOLS, type Market } from '../data/binance';
import { KINDS } from '../engine/indicators';
import type { Kind, Setup } from '../engine/types';

const operand = z
  .object({ kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]), args: z.array(z.number()).max(3) })
  .refine(({ kind, args }) => {
    const specs = KINDS[kind].args;
    return args.length === specs.length && specs.every((s, i) => args[i]! >= s.min && args[i]! <= s.max && (!s.whole || Number.isInteger(args[i])));
  });
const rule = z.object({ left: operand, op: z.enum(['above', 'below', 'crossesAbove', 'crossesBelow']), right: operand });
const ruleSet = z.object({ match: z.enum(['all', 'any']), rules: z.array(rule).max(6) });

/** Limits of the plain number fields. The form uses the same ones. */
export const LIMITS = {
  stop: { min: 0.1, max: 99 },
  target: { min: 0.1, max: 99 },
  cash: { min: 1, max: 1e12 },
  size: { min: 1, max: 100 },
  fee: { min: 0, max: 5 },
  slippage: { min: 0, max: 5 },
};
const within = (key: keyof typeof LIMITS) => z.number().min(LIMITS[key].min).max(LIMITS[key].max);

export const setupSchema: z.ZodType<Setup> = z.object({
  direction: z.enum(['long', 'short']),
  entry: ruleSet,
  exit: ruleSet,
  stop: within('stop').nullable(),
  target: within('target').nullable(),
  cash: within('cash'),
  size: within('size'),
  fee: within('fee'),
  slippage: within('slippage'),
});

export type Source = { type: 'sample' } | { type: 'csv' } | ({ type: 'market' } & Market);
const source: z.ZodType<Source> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sample') }),
  z.object({ type: z.literal('csv') }),
  z.object({
    type: z.literal('market'),
    symbol: z.enum(SYMBOLS),
    interval: z.enum(Object.keys(INTERVALS) as [keyof typeof INTERVALS]),
    bars: z.number().refine((n) => COUNTS.includes(n)),
  }),
]);

const saved = z.object({ setup: setupSchema, source });
export type Saved = z.infer<typeof saved>;

const KEY = 'barwise:work';

export function save(work: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(work));
  } catch {
    // Storage is full or blocked. The app works without it.
  }
}

function read(text: string | null): Saved | null {
  if (!text) return null;
  try {
    return saved.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export const toHash = (work: Saved) => `#s=${encodeURIComponent(JSON.stringify(work))}`;

/** A shared link wins over the saved work. A broken one is reported instead of failing silently. */
export function start(hash: string): { work: Saved | null; note: string | null } {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // See save().
  }
  if (hash.startsWith('#s=')) {
    let text: string | null = null;
    try {
      text = decodeURIComponent(hash.slice(3));
    } catch {
      // Cut in the middle of a character.
    }
    const work = read(text);
    if (work) return { work, note: null };
    return { work: read(stored), note: 'This link is damaged or incomplete, so its strategy could not be opened.' };
  }
  return { work: read(stored), note: null };
}
