import { Order } from './data';
import {
  applyFilters, daysBetween, kpis, paginate, pctChange, periodFor, revenueBy, revenueSeries, searchOrders, sortOrders, toCsv,
} from './metrics';

const o = (p: Partial<Order>): Order => ({
  id: 'ORD-1', date: '2026-11-30', customer: 'Nova Labs', region: 'Europe', channel: 'Organic',
  product: 'Team plan', amount: 100, status: 'paid', ...p,
});

const sample: Order[] = [
  o({ id: 'ORD-1', date: '2026-11-01', amount: 100 }),
  o({ id: 'ORD-2', date: '2026-11-02', amount: 50, region: 'Asia Pacific', channel: 'Email' }),
  o({ id: 'ORD-3', date: '2026-11-02', amount: 30, status: 'refunded' }),
  o({ id: 'ORD-4', date: '2026-11-03', amount: 20, status: 'pending', customer: 'Kite "Q" Co' }),
];

describe('periodFor', () => {
  it('builds equal current and previous windows', () => {
    const p = periodFor('7d', '2026-11-30');
    expect(p).toEqual({ start: '2026-11-24', end: '2026-11-30', prevStart: '2026-11-17', prevEnd: '2026-11-23', days: 7 });
    const y = periodFor('12m', '2026-11-30');
    expect(daysBetween(y.start, y.end)).toBe(364);
    expect(daysBetween(y.prevStart, y.prevEnd)).toBe(364);
  });
});

describe('kpis', () => {
  it('counts revenue from paid orders only and computes refund rate', () => {
    expect(kpis(sample)).toEqual({ revenue: 150, orders: 4, aov: 75, refundRate: 0.25 });
  });
  it('handles an empty list without NaN', () => {
    expect(kpis([])).toEqual({ revenue: 0, orders: 0, aov: 0, refundRate: 0 });
  });
});

describe('pctChange', () => {
  it('returns relative change, or null when there is no base', () => {
    expect(pctChange(120, 100)).toBeCloseTo(0.2);
    expect(pctChange(50, 100)).toBeCloseTo(-0.5);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
  });
});

describe('filters and grouping', () => {
  it('filters by region and channel', () => {
    expect(applyFilters(sample, { region: 'Asia Pacific', channel: 'all' }).map((x) => x.id)).toEqual(['ORD-2']);
    expect(applyFilters(sample, { region: 'all', channel: 'Organic' })).toHaveLength(3);
  });

  it('groups paid revenue, largest first, with shares', () => {
    const r = revenueBy(sample, 'region');
    expect(r.map((s) => s.key)).toEqual(['Europe', 'Asia Pacific']);
    expect(r[0].share).toBeCloseTo(2 / 3);
  });

  it('buckets by day for short ranges and fills empty days with 0', () => {
    const s = revenueSeries(sample, '2026-11-01', '2026-11-04');
    expect(s).toEqual([
      { label: '2026-11-01', value: 100 },
      { label: '2026-11-02', value: 50 },
      { label: '2026-11-03', value: 0 },
      { label: '2026-11-04', value: 0 },
    ]);
  });

  it('buckets by week and by month for longer ranges', () => {
    expect(revenueSeries(sample, '2026-09-01', '2026-11-29')).toHaveLength(13);
    expect(revenueSeries(sample, '2025-12-01', '2026-11-30')).toHaveLength(12);
  });
});

describe('table helpers', () => {
  it('searches id, customer and product, and filters status', () => {
    expect(searchOrders(sample, 'kite', 'all').map((x) => x.id)).toEqual(['ORD-4']);
    expect(searchOrders(sample, '', 'refunded').map((x) => x.id)).toEqual(['ORD-3']);
    expect(searchOrders(sample, 'nothing', 'all')).toEqual([]);
  });

  it('sorts numbers and strings in both directions', () => {
    expect(sortOrders(sample, { key: 'amount', dir: 'asc' }).map((x) => x.amount)).toEqual([20, 30, 50, 100]);
    expect(sortOrders(sample, { key: 'date', dir: 'desc' })[0].id).toBe('ORD-4');
  });

  it('paginates and clamps the page', () => {
    const items = Array.from({ length: 23 }, (_, i) => i);
    expect(paginate(items, 3, 10)).toEqual({ rows: [20, 21, 22], page: 3, pages: 3 });
    expect(paginate(items, 99, 10).page).toBe(3);
    expect(paginate([], 1, 10)).toEqual({ rows: [], page: 1, pages: 1 });
  });

  it('writes valid CSV with quoted fields', () => {
    const csv = toCsv([sample[3]]).split('\n');
    expect(csv[0]).toBe('id,date,customer,region,channel,product,amount,status');
    expect(csv[1]).toBe('ORD-4,2026-11-03,"Kite ""Q"" Co",Europe,Organic,Team plan,20,pending');
  });
});
