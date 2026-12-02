import { Channel, Order, Region, Status, addDays } from './data';

export type RangeKey = '7d' | '30d' | '90d' | '12m';
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '12m', label: '12 months', days: 365 },
];

export interface Filters {
  range: RangeKey;
  region: Region | 'all';
  channel: Channel | 'all';
}

export interface Period {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
  days: number;
}

/**
 * Current period = last N days up to `end`; previous period = the N days before it.
 * The data set spans two years, so even "12 months" has a full previous period.
 */
export function periodFor(range: RangeKey, end: string): Period {
  const days = RANGES.find((r) => r.key === range)?.days ?? 30;
  const start = addDays(end, -(days - 1));
  const prevEnd = addDays(start, -1);
  return { start, end, prevStart: addDays(prevEnd, -(days - 1)), prevEnd, days };
}

export function inRange(o: Order, start: string, end: string): boolean {
  return o.date >= start && o.date <= end; // ISO dates compare as strings
}

export function applyFilters(orders: Order[], f: Pick<Filters, 'region' | 'channel'>): Order[] {
  return orders.filter(
    (o) => (f.region === 'all' || o.region === f.region) && (f.channel === 'all' || o.channel === f.channel),
  );
}

export interface Kpis {
  revenue: number;
  orders: number;
  aov: number;
  refundRate: number; // 0..1
}

/** Revenue counts paid orders only; refunds are tracked as a rate. */
export function kpis(orders: Order[]): Kpis {
  let revenue = 0;
  let paid = 0;
  let refunded = 0;
  for (const o of orders) {
    if (o.status === 'paid') {
      revenue += o.amount;
      paid++;
    } else if (o.status === 'refunded') refunded++;
  }
  return {
    revenue: round2(revenue),
    orders: orders.length,
    aov: paid ? round2(revenue / paid) : 0,
    refundRate: orders.length ? refunded / orders.length : 0,
  };
}

/** Relative change; null when there is nothing to compare with. */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / Math.abs(previous);
}

export interface Point {
  label: string; // bucket start date
  value: number;
}

/** Paid revenue bucketed per day (≤ 31 days), per week (≤ 120) or per month. */
export function revenueSeries(orders: Order[], start: string, end: string): Point[] {
  const span = daysBetween(start, end) + 1;
  const bucket = span <= 31 ? 'day' : span <= 120 ? 'week' : 'month';
  const keys: string[] = [];
  const sums = new Map<string, number>();
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const k = bucketKey(d, start, bucket);
    if (!sums.has(k)) {
      sums.set(k, 0);
      keys.push(k);
    }
  }
  for (const o of orders) {
    if (o.status !== 'paid' || !inRange(o, start, end)) continue;
    const k = bucketKey(o.date, start, bucket);
    sums.set(k, (sums.get(k) ?? 0) + o.amount);
  }
  return keys.map((k) => ({ label: k, value: round2(sums.get(k) ?? 0) }));
}

function bucketKey(date: string, start: string, bucket: 'day' | 'week' | 'month'): string {
  if (bucket === 'day') return date;
  if (bucket === 'month') return date.slice(0, 7) + '-01';
  return addDays(start, Math.floor(daysBetween(start, date) / 7) * 7);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

export interface Slice {
  key: string;
  value: number;
  share: number;
}

/** Paid revenue grouped by a field, largest first. */
export function revenueBy(orders: Order[], field: 'region' | 'channel' | 'product'): Slice[] {
  const sums = new Map<string, number>();
  let total = 0;
  for (const o of orders) {
    if (o.status !== 'paid') continue;
    sums.set(o[field], (sums.get(o[field]) ?? 0) + o.amount);
    total += o.amount;
  }
  return [...sums.entries()]
    .map(([key, value]) => ({ key, value: round2(value), share: total ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

export type SortKey = 'id' | 'date' | 'customer' | 'region' | 'channel' | 'product' | 'amount' | 'status';
export interface Sort {
  key: SortKey;
  dir: 'asc' | 'desc';
}

export function searchOrders(orders: Order[], query: string, status: Status | 'all'): Order[] {
  const q = query.trim().toLowerCase();
  return orders.filter(
    (o) =>
      (status === 'all' || o.status === status) &&
      (!q || o.id.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q) || o.product.toLowerCase().includes(q)),
  );
}

export function sortOrders(orders: Order[], sort: Sort): Order[] {
  const m = sort.dir === 'asc' ? 1 : -1;
  return [...orders].sort((a, b) => {
    const x = a[sort.key];
    const y = b[sort.key];
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return c * m || a.id.localeCompare(b.id) * m;
  });
}

export function paginate<T>(items: T[], page: number, size: number): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((p - 1) * size, p * size), page: p, pages };
}

/** RFC 4180 CSV: quotes fields containing commas, quotes or newlines. */
export function toCsv(orders: Order[]): string {
  const head = ['id', 'date', 'customer', 'region', 'channel', 'product', 'amount', 'status'];
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [head.join(','), ...orders.map((o) => head.map((h) => esc(o[h as keyof Order])).join(','))].join('\n');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
