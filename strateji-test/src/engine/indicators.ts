import type { Candles, Kind, Operand } from './types';

type Pane = 'price' | 'rsi' | 'macd' | 'atr' | 'volume';
interface Arg { name: string; initial: number; min: number; max: number; whole: boolean }
interface Info {
  label: string;
  args: Arg[];
  /** Where the line is drawn. A number has no pane of its own. */
  pane: Pane | null;
  /** Kinds of one family share their settings when one of them is swept. */
  family?: string;
}

const length = (initial: number, name = 'Length', min = 1): Arg => ({ name, initial, min, max: 500, whole: true });
const width: Arg = { name: 'Width', initial: 2, min: 0.1, max: 10, whole: false };

export const KINDS: Record<Kind, Info> = {
  close: { label: 'Close', args: [], pane: 'price' },
  open: { label: 'Open', args: [], pane: 'price' },
  high: { label: 'High', args: [], pane: 'price' },
  low: { label: 'Low', args: [], pane: 'price' },
  sma: { label: 'Simple average', args: [length(20)], pane: 'price' },
  ema: { label: 'Exponential average', args: [length(20)], pane: 'price' },
  highest: { label: 'Highest of earlier bars', args: [length(20, 'Bars')], pane: 'price' },
  lowest: { label: 'Lowest of earlier bars', args: [length(20, 'Bars')], pane: 'price' },
  bbUpper: { label: 'Upper Bollinger band', args: [length(20, 'Length', 2), width], pane: 'price', family: 'bb' },
  bbLower: { label: 'Lower Bollinger band', args: [length(20, 'Length', 2), width], pane: 'price', family: 'bb' },
  rsi: { label: 'RSI', args: [length(14, 'Length', 2)], pane: 'rsi' },
  macd: { label: 'MACD line', args: [length(12, 'Fast'), length(26, 'Slow')], pane: 'macd', family: 'macd' },
  macdSignal: { label: 'MACD signal', args: [length(12, 'Fast'), length(26, 'Slow'), length(9, 'Signal')], pane: 'macd', family: 'macd' },
  atr: { label: 'Average true range', args: [length(14)], pane: 'atr' },
  volume: { label: 'Volume', args: [], pane: 'volume' },
  volumeSma: { label: 'Average volume', args: [length(20)], pane: 'volume' },
  number: { label: 'Number', args: [{ name: 'Value', initial: 0, min: -1e12, max: 1e12, whole: false }], pane: null },
};

const SHORT: Partial<Record<Kind, string>> = {
  sma: 'SMA', ema: 'EMA', highest: 'Highest', lowest: 'Lowest', bbUpper: 'Upper band', bbLower: 'Lower band',
  macd: 'MACD', macdSignal: 'MACD signal', atr: 'ATR',
};

export function operandLabel({ kind, args }: Operand) {
  if (kind === 'number') return String(args[0]);
  return [SHORT[kind] ?? KINDS[kind].label, args.join(', ')].filter(Boolean).join(' ');
}
export const operandKey = (o: Operand) => `${o.kind}(${o.args.join(',')})`;
export const makeOperand = (kind: Kind): Operand => ({ kind, args: KINDS[kind].args.map((a) => a.initial) });

const blank = (n: number) => new Float64Array(n).fill(NaN);

/** Values before the first full window stay NaN, so no rule can fire on half-ready numbers. */
export function sma(values: Float64Array, len: number) {
  const out = blank(values.length);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= len) sum -= values[i - len]!;
    if (i >= len - 1) out[i] = sum / len;
  }
  return out;
}

/** Starts from the simple average of the first `len` valid values. */
export function ema(values: Float64Array, len: number) {
  const out = blank(values.length);
  const k = 2 / (len + 1);
  let first = 0;
  while (first < values.length && Number.isNaN(values[first]!)) first++;
  let sum = 0;
  for (let i = first; i < values.length; i++) {
    const done = i - first;
    if (done < len) {
      sum += values[i]!;
      if (done === len - 1) out[i] = sum / len;
    } else out[i] = out[i - 1]! + k * (values[i]! - out[i - 1]!);
  }
  return out;
}

/** Highest (sign 1) or lowest (sign -1) of the `len` bars before each bar. The bar itself is left out. */
function extreme(values: Float64Array, len: number, sign: 1 | -1) {
  const out = blank(values.length);
  const queue: number[] = [];
  let head = 0;
  for (let i = 0; i < values.length; i++) {
    if (i >= len) {
      while (queue[head]! < i - len) head++;
      out[i] = values[queue[head]!]!;
    }
    while (queue.length > head && sign * values[queue[queue.length - 1]!]! <= sign * values[i]!) queue.pop();
    queue.push(i);
  }
  return out;
}

function band(close: Float64Array, len: number, widthInDeviations: number) {
  const mean = sma(close, len);
  return mean.map((m, i) => {
    if (Number.isNaN(m)) return NaN;
    let squares = 0;
    for (let j = i - len + 1; j <= i; j++) squares += (close[j]! - m) ** 2;
    return m + widthInDeviations * Math.sqrt(squares / len);
  });
}

/** Wilder's smoothing, used by RSI and ATR. `values[0]` is not used: it needs an earlier bar. */
function wilder(values: Float64Array, len: number) {
  const out = blank(values.length);
  let sum = 0;
  for (let i = 1; i < values.length; i++) {
    if (i <= len) {
      sum += values[i]!;
      if (i === len) out[i] = sum / len;
    } else out[i] = (out[i - 1]! * (len - 1) + values[i]!) / len;
  }
  return out;
}

function rsi(close: Float64Array, len: number) {
  const change = close.map((c, i) => (i ? c - close[i - 1]! : 0));
  const up = wilder(change.map((c) => Math.max(c, 0)), len);
  const down = wilder(change.map((c) => Math.max(-c, 0)), len);
  return up.map((u, i) => (u + down[i]! === 0 ? 50 : (100 * u) / (u + down[i]!)));
}

function trueRange({ high, low, close }: Candles) {
  return high.map((h, i) => (i ? Math.max(h, close[i - 1]!) - Math.min(low[i]!, close[i - 1]!) : h - low[i]!));
}

export function compute(c: Candles, { kind, args }: Operand): Float64Array {
  const [a = 1, b = 1, d = 1] = args;
  switch (kind) {
    case 'number': return new Float64Array(c.close.length).fill(a);
    case 'sma': return sma(c.close, a);
    case 'ema': return ema(c.close, a);
    case 'volumeSma': return sma(c.volume, a);
    case 'highest': return extreme(c.high, a, 1);
    case 'lowest': return extreme(c.low, a, -1);
    case 'bbUpper': return band(c.close, a, b);
    case 'bbLower': return band(c.close, a, -b);
    case 'rsi': return rsi(c.close, a);
    case 'atr': return wilder(trueRange(c), a);
    case 'macd': {
      const slow = ema(c.close, b);
      return ema(c.close, a).map((v, i) => v - slow[i]!);
    }
    case 'macdSignal': return ema(compute(c, { kind: 'macd', args: [a, b] }), d);
    default: return c[kind];
  }
}

/** Remembers every line it has computed, so a sweep computes each average once. */
export function indicatorCache(candles: Candles) {
  const lines = new Map<string, Float64Array>();
  return (operand: Operand) => {
    const key = operandKey(operand);
    let line = lines.get(key);
    if (!line) lines.set(key, (line = compute(candles, operand)));
    return line;
  };
}
export type GetLine = ReturnType<typeof indicatorCache>;
