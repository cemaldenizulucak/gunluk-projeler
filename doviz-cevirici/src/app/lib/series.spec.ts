import {
  geometry,
  isRange,
  nearestIndex,
  SeriesResponse,
  startDate,
  stats,
  toPoints,
  todayIso,
} from './series';

const series: SeriesResponse = {
  base: 'EUR',
  start_date: '2026-12-01',
  end_date: '2026-12-04',
  rates: {
    '2026-12-03': { USD: 1.1, TRY: 38.5 },
    '2026-12-01': { USD: 1.0, TRY: 36 },
    '2026-12-02': { USD: 1.2, TRY: 36 },
    '2026-12-04': { TRY: 38 },
  },
};

describe('toPoints', () => {
  it('sorts by date and builds cross rates, skipping days without both legs', () => {
    expect(toPoints(series, 'USD', 'TRY')).toEqual([
      { date: '2026-12-01', rate: 36 },
      { date: '2026-12-02', rate: 30 },
      { date: '2026-12-03', rate: 35 },
    ]);
  });

  it('handles EUR on either side', () => {
    expect(toPoints(series, 'EUR', 'TRY').map((p) => p.rate)).toEqual([36, 36, 38.5, 38]);
    expect(toPoints(series, 'USD', 'EUR')[0].rate).toBe(1);
  });
});

describe('stats', () => {
  it('finds low, high and change', () => {
    const s = stats(toPoints(series, 'USD', 'TRY'))!;
    expect(s.min).toEqual({ date: '2026-12-02', rate: 30 });
    expect(s.max).toEqual({ date: '2026-12-01', rate: 36 });
    expect(s.change).toBe(-1);
    expect(s.changePct).toBeCloseTo(-2.7778, 3);
  });

  it('returns null with no data', () => {
    expect(stats([])).toBeNull();
  });
});

describe('dates', () => {
  it('counts back in UTC across months and years', () => {
    expect(startDate('2026-12-13', 30)).toBe('2026-11-13');
    expect(startDate('2026-01-05', 7)).toBe('2025-12-29');
    expect(startDate('2024-03-31', 31)).toBe('2024-02-29');
  });

  it('gives today as an ISO day and validates range ids', () => {
    expect(todayIso(new Date(2026, 11, 13, 23, 30))).toBe('2026-12-13');
    expect(isRange('1M')).toBe(true);
    expect(isRange('5Y')).toBe(false);
  });
});

describe('geometry', () => {
  const pts = [
    { date: 'a', rate: 1 },
    { date: 'b', rate: 3 },
    { date: 'c', rate: 2 },
  ];

  it('spreads points across the width and puts the highest rate at the top', () => {
    const g = geometry(pts, 100, 50, 10);
    expect(g.xs).toEqual([10, 50, 90]);
    expect(g.ys[1]).toBeLessThan(g.ys[2]);
    expect(g.ys[2]).toBeLessThan(g.ys[0]);
    expect(g.line.startsWith('M10,')).toBe(true);
    expect(g.area.endsWith('Z')).toBe(true);
    expect(g.ticks).toHaveLength(4);
    expect(g.ticks[0].value).toBeGreaterThan(3);
  });

  it('does not divide by zero on a flat line or crash on empty data', () => {
    const flat = geometry(
      [
        { date: 'a', rate: 2 },
        { date: 'b', rate: 2 },
      ],
      100,
      50,
    );
    expect(flat.ys.every((y) => Number.isFinite(y))).toBe(true);
    expect(geometry([], 100, 50).line).toBe('');
  });

  it('finds the nearest point to a pointer position', () => {
    expect(nearestIndex([10, 50, 90], 62)).toBe(1);
    expect(nearestIndex([10, 50, 90], 85)).toBe(2);
    expect(nearestIndex([], 5)).toBe(-1);
  });
});
