import { RateTable } from './money';

/** Frankfurter time series: one rate table per business day. */
export interface SeriesResponse {
  base: string;
  start_date: string;
  end_date: string;
  rates: Record<string, Record<string, number>>;
}

export interface Point {
  date: string;
  rate: number;
}

export interface SeriesStats {
  first: number;
  last: number;
  min: Point;
  max: Point;
  change: number;
  changePct: number;
}

export type RangeId = '1W' | '1M' | '3M' | '1Y';

export const RANGES: { id: RangeId; label: string; days: number }[] = [
  { id: '1W', label: '1W', days: 7 },
  { id: '1M', label: '30D', days: 30 },
  { id: '3M', label: '3M', days: 91 },
  { id: '1Y', label: '1Y', days: 365 },
];

export function isRange(value: unknown): value is RangeId {
  return RANGES.some((r) => r.id === value);
}

/** ISO date (YYYY-MM-DD) `days` before `today`, computed in UTC so DST never shifts it. */
export function startDate(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(now = new Date()): string {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

/** Turns an EUR-based series into one cross-rate line for any pair, oldest first. */
export function toPoints(series: SeriesResponse, from: string, to: string): Point[] {
  const points: Point[] = [];
  for (const date of Object.keys(series.rates).sort()) {
    const table: RateTable = { base: series.base, date, rates: series.rates[date] };
    const f = from === table.base ? 1 : table.rates[from];
    const t = to === table.base ? 1 : table.rates[to];
    if (f && t) points.push({ date, rate: t / f });
  }
  return points;
}

export function stats(points: Point[]): SeriesStats | null {
  if (points.length === 0) return null;
  let min = points[0];
  let max = points[0];
  for (const p of points) {
    if (p.rate < min.rate) min = p;
    if (p.rate > max.rate) max = p;
  }
  const first = points[0].rate;
  const last = points[points.length - 1].rate;
  return {
    first,
    last,
    min,
    max,
    change: last - first,
    changePct: first === 0 ? 0 : ((last - first) / first) * 100,
  };
}

export interface ChartGeometry {
  line: string;
  area: string;
  xs: number[];
  ys: number[];
  ticks: { y: number; value: number }[];
}

/** SVG paths for a line chart in a `width` × `height` box with `pad` on every side. */
export function geometry(points: Point[], width: number, height: number, pad = 8): ChartGeometry {
  if (points.length === 0) return { line: '', area: '', xs: [], ys: [], ticks: [] };
  const rates = points.map((p) => p.rate);
  let lo = Math.min(...rates);
  let hi = Math.max(...rates);
  if (hi === lo) {
    const bump = lo === 0 ? 1 : Math.abs(lo) * 0.01;
    lo -= bump;
    hi += bump;
  }
  const span = hi - lo;
  lo -= span * 0.08;
  hi += span * 0.08;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const xs = points.map((_, i) =>
    points.length === 1 ? width / 2 : pad + (i / (points.length - 1)) * innerW,
  );
  const ys = rates.map((r) => pad + (1 - (r - lo) / (hi - lo)) * innerH);
  const round = (n: number) => Math.round(n * 100) / 100;
  const line = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${round(x)},${round(ys[i])}`).join(' ');
  const area = `${line} L${round(xs[xs.length - 1])},${height - pad} L${round(xs[0])},${height - pad} Z`;
  const ticks = [0, 1, 2, 3].map((i) => {
    const value = hi - ((hi - lo) * i) / 3;
    return { y: round(pad + (innerH * i) / 3), value };
  });
  return { line, area, xs, ys, ticks };
}

/** Index of the point closest to an x position (pointer hover). */
export function nearestIndex(xs: number[], x: number): number {
  if (xs.length === 0) return -1;
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  return best;
}

export function formatDay(iso: string, withYear = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}
