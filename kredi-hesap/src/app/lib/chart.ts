/** Chart geometry kept framework-free so it can be unit-tested. */
import { Row } from './loan';

export interface ChartBox {
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
}

export interface Point {
  n: number;
  balance: number;
  cumInterest: number;
}

/** Month 0 (the full principal) followed by the balance after each payment. */
export function points(principal: number, rows: Row[]): Point[] {
  const out: Point[] = [{ n: 0, balance: principal, cumInterest: 0 }];
  let cum = 0;
  for (const r of rows) {
    cum += r.interest;
    out.push({ n: r.n, balance: r.balance, cumInterest: Math.round(cum * 100) / 100 });
  }
  return out;
}

export function scales(box: ChartBox, maxN: number, maxY: number) {
  const w = box.width - box.pad.left - box.pad.right;
  const h = box.height - box.pad.top - box.pad.bottom;
  const x = (n: number) => box.pad.left + (maxN ? (n / maxN) * w : 0);
  const y = (v: number) => box.pad.top + h - (maxY ? (v / maxY) * h : 0);
  return { x, y };
}

export function path(
  pts: Point[],
  key: 'balance' | 'cumInterest',
  sx: (n: number) => number,
  sy: (v: number) => number,
): string {
  return pts
    .map((p, i) => `${i ? 'L' : 'M'}${sx(p.n).toFixed(1)},${sy(p[key]).toFixed(1)}`)
    .join('');
}

/** "Nice" axis maximum and 4-5 tick values: 347,000 → 400,000 with ticks every 100,000. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

/** Compact axis labels: 1,250,000 → "1.25M", 40,000 → "40k". */
export function compact(v: number): string {
  if (v >= 1e6) return `${+(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(1)}k`;
  return String(v);
}
