import type { Candles } from '../engine/types';

/** Rows of time, open, high, low, close, volume. */
export function fromRows(rows: number[][]): Candles {
  const column = (index: number) => Float64Array.from(rows, (r) => r[index]!);
  return { time: column(0), open: column(1), high: column(2), low: column(3), close: column(4), volume: column(5) };
}

/** Says what is wrong with a row, or null. */
export function rowProblem([time, open, high, low, close, volume]: number[]) {
  if (!Number.isFinite(time)) return 'the date is not readable';
  if (![open, high, low, close].every((v) => Number.isFinite(v) && v! > 0)) return 'a price is missing or not above zero';
  if (high! < Math.max(open!, close!, low!) || low! > Math.min(open!, close!)) return 'high and low do not enclose open and close';
  if (!Number.isFinite(volume) || volume! < 0) return 'the volume is not a number';
  return null;
}
