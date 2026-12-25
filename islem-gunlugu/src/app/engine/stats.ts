import type { ClosedTrade, WallTime } from './trade';

export interface EquityPoint {
  at: WallTime;
  balance: number;
  /** Distance below the highest balance so far, as a share of it (0 to 1, or more after a wipe-out). */
  drawdown: number;
  closed: ClosedTrade;
}

export interface Drawdown {
  amount: number;
  share: number;
  peakAt: WallTime | null;
  troughAt: WallTime;
  /** Null while the balance is still below that peak. */
  recoveredAt: WallTime | null;
}

export interface Summary {
  count: number;
  wins: number;
  losses: number;
  net: number;
  fees: number;
  winRate: number | null;
  averageWin: number | null;
  averageLoss: number | null;
  /** Gross wins divided by gross losses. Null without a losing trade: there is nothing to divide by. */
  profitFactor: number | null;
  perTrade: number | null;
  averageR: number | null;
  /** How many trades had a stop, so an R. */
  rCount: number;
  worstLosingRun: number;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: readonly number[]) => (values.length ? sum(values) / values.length : null);

export function summarize(closed: readonly ClosedTrade[]): Summary {
  const nets = closed.map((c) => c.net);
  const wins = nets.filter((n) => n > 0);
  const losses = nets.filter((n) => n < 0);
  const rs = rValues(closed);
  let run = 0;
  let worst = 0;
  for (const n of nets) {
    run = n < 0 ? run + 1 : 0;
    worst = Math.max(worst, run);
  }
  return {
    count: closed.length,
    wins: wins.length,
    losses: losses.length,
    net: sum(nets),
    fees: sum(closed.map((c) => c.trade.fees)),
    winRate: closed.length ? wins.length / closed.length : null,
    averageWin: mean(wins),
    averageLoss: mean(losses),
    profitFactor: losses.length ? sum(wins) / -sum(losses) : null,
    perTrade: mean(nets),
    averageR: mean(rs),
    rCount: rs.length,
    worstLosingRun: worst,
  };
}

export const rValues = (closed: readonly ClosedTrade[]): number[] =>
  closed.flatMap((c) => (c.r === null ? [] : [c.r]));

export function equityCurve(closed: readonly ClosedTrade[], start: number): EquityPoint[] {
  let balance = start;
  let peak = start;
  return closed.map((c) => {
    balance += c.net;
    peak = Math.max(peak, balance);
    return { at: c.closedAt, balance, drawdown: (peak - balance) / peak, closed: c };
  });
}

/** The deepest fall from a high, as a share of that high. Null when the balance never fell. */
export function maxDrawdown(curve: readonly EquityPoint[], start: number): Drawdown | null {
  let peak = start;
  let peakAt: WallTime | null = null;
  let worst: Drawdown | null = null;
  let worstPeak = start;
  for (const p of curve) {
    if (p.balance >= peak) {
      if (worst && worst.recoveredAt === null && p.balance >= worstPeak) worst.recoveredAt = p.at;
      peak = p.balance;
      peakAt = p.at;
    } else if (p.drawdown > (worst?.share ?? 0)) {
      worst = {
        amount: peak - p.balance,
        share: p.drawdown,
        peakAt,
        troughAt: p.at,
        recoveredAt: null,
      };
      worstPeak = peak;
    }
  }
  return worst;
}

/** Small seeded generator, so that the same trades always give the same answer. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type Verdict = 'too-few' | 'edge' | 'unclear' | 'losing';

export interface Edge {
  verdict: Verdict;
  mean: number | null;
  low: number | null;
  high: number | null;
  count: number;
}

export const MIN_SAMPLE = 20;
const RESAMPLES = 2000;

/**
 * How far the average R could be from the truth by luck alone: a 95% bootstrap interval.
 * R results are skewed (losses stop near -1, wins run), so resampling the real trades fits better
 * than a formula that assumes a bell curve.
 */
export function edgeOf(rs: readonly number[]): Edge {
  const average = mean(rs);
  if (rs.length < MIN_SAMPLE || average === null) {
    return { verdict: 'too-few', mean: average, low: null, high: null, count: rs.length };
  }
  const random = seededRandom(rs.length);
  const means = new Float64Array(RESAMPLES);
  for (let i = 0; i < RESAMPLES; i++) {
    let total = 0;
    for (let j = 0; j < rs.length; j++) total += rs[Math.floor(random() * rs.length)];
    means[i] = total / rs.length;
  }
  means.sort();
  const low = means[Math.floor(RESAMPLES * 0.025)];
  const high = means[Math.ceil(RESAMPLES * 0.975) - 1];
  const verdict = low > 0 ? 'edge' : high < 0 ? 'losing' : 'unclear';
  return { verdict, mean: average, low, high, count: rs.length };
}

export interface Bin {
  from: number;
  to: number;
  label: string;
  count: number;
}

const BIN = 0.5;
const LOWEST = -2;
const HIGHEST = 4;

/** Half-R bins. Everything beyond the ends is collected in the first and last bin. */
export function rHistogram(rs: readonly number[]): Bin[] {
  const bins: Bin[] = [{ from: -Infinity, to: LOWEST, label: `below ${LOWEST}R`, count: 0 }];
  for (let from = LOWEST; from < HIGHEST; from += BIN) {
    bins.push({ from, to: from + BIN, label: `${from}R to ${from + BIN}R`, count: 0 });
  }
  bins.push({ from: HIGHEST, to: Infinity, label: `${HIGHEST}R or more`, count: 0 });
  for (const r of rs) {
    // A full stop-out is -1 in theory and -0.9999999 in floating point.
    const value = Math.round(r * 1e6) / 1e6;
    bins.find((b) => value >= b.from && value < b.to)!.count++;
  }
  return bins;
}

export function dailyNet(
  closed: readonly ClosedTrade[],
): Map<string, { net: number; count: number }> {
  const days = new Map<string, { net: number; count: number }>();
  for (const c of closed) {
    const key = c.closedAt.slice(0, 10);
    const day = days.get(key) ?? { net: 0, count: 0 };
    days.set(key, { net: day.net + c.net, count: day.count + 1 });
  }
  return days;
}
