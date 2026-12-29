import type { Candles, Stats, Trade } from './types';

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

/** Largest fall from an earlier high, as a share of that high. */
export function maxDrawdown(start: number, equity: Float64Array) {
  let peak = start;
  let worst = 0;
  for (const value of equity) {
    peak = Math.max(peak, value);
    worst = Math.max(worst, 1 - value / peak);
  }
  return worst;
}

export function computeStats(candles: Candles, from: number, equity: Float64Array, hold: Float64Array, trades: Trade[], cash: number, barsHeld: number): Stats {
  const n = equity.length;
  const finalEquity = n ? equity[n - 1]! : cash;
  const span = n > 1 ? (candles.time[from + n - 1]! - candles.time[from]!) * (n / (n - 1)) : 0;

  let sum = 0;
  let squares = 0;
  for (let i = 0; i < n; i++) {
    const before = i ? equity[i - 1]! : cash;
    const change = before > 0 ? equity[i]! / before - 1 : 0;
    sum += change;
    squares += change * change;
  }
  const mean = n ? sum / n : 0;
  const deviation = n > 1 ? Math.sqrt(Math.max(0, squares - n * mean * mean) / (n - 1)) : 0;

  const won = trades.filter((t) => t.profit > 0);
  const gains = won.reduce((s, t) => s + t.profit, 0);
  const losses = trades.reduce((s, t) => s + Math.max(0, -t.profit), 0);
  return {
    finalEquity,
    totalReturn: finalEquity / cash - 1,
    yearlyReturn: span >= 90 * DAY ? (finalEquity / cash) ** (YEAR / span) - 1 : null,
    holdReturn: n ? hold[n - 1]! / cash - 1 : 0,
    maxDrawdown: maxDrawdown(cash, equity),
    sharpe: deviation > 0 && span > 0 ? (mean / deviation) * Math.sqrt((n * YEAR) / span) : null,
    trades: trades.length,
    winRate: trades.length ? won.length / trades.length : null,
    profitFactor: trades.length ? (losses ? gains / losses : gains ? Infinity : null) : null,
    exposure: n ? barsHeld / n : 0,
    costs: trades.reduce((s, t) => s + t.costs, 0),
  };
}
