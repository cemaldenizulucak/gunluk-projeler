import {
  edgeOf,
  equityCurve,
  maxDrawdown,
  rHistogram,
  rValues,
  seededRandom,
  summarize,
} from './stats';
import { biggestLeaks, breakdown, groupLabel, without } from './breakdown';
import { closedTrades, problems, stopIsValid, toMinutes, type Trade, weekday } from './trade';

let n = 0;
const trade = (patch: Partial<Trade> = {}): Trade => ({
  id: `t${n++}`,
  symbol: 'ABC',
  side: 'long',
  qty: 10,
  entry: 100,
  exit: 110,
  stop: 95,
  fees: 0,
  pointValue: 1,
  openedAt: '2026-12-01T10:00',
  closedAt: '2026-12-01T11:00',
  tags: [],
  note: '',
  ...patch,
});
/** One closed trade per result, a day apart. */
const results = (...nets: number[]) =>
  closedTrades(
    nets.map((net, i) => {
      const day = `2026-12-${String(i + 1).padStart(2, '0')}`;
      return trade({ qty: 1, exit: 100 + net, openedAt: `${day}T10:00`, closedAt: `${day}T11:00` });
    }),
  );

describe('one trade', () => {
  it('computes net and R after fees for a long', () => {
    const [c] = closedTrades([trade({ fees: 5 })]);
    expect(c.net).toBe(95);
    expect(c.r).toBeCloseTo(1.9);
    expect(c.minutes).toBe(60);
  });
  it('earns when a short falls, and uses the point value for both result and risk', () => {
    const [c] = closedTrades([trade({ side: 'short', exit: 90, stop: 105, pointValue: 50 })]);
    expect(c.net).toBe(5000);
    expect(c.r).toBe(2);
  });
  it('has no R without a stop, and ignores open positions', () => {
    const closed = closedTrades([trade({ stop: null }), trade({ exit: null, closedAt: null })]);
    expect(closed).toHaveLength(1);
    expect(closed[0].r).toBeNull();
  });
  it('orders by exit, not by entry', () => {
    const a = trade({ openedAt: '2026-12-01T09:00', closedAt: '2026-12-03T09:00' });
    const b = trade({ openedAt: '2026-12-02T09:00', closedAt: '2026-12-02T10:00' });
    expect(closedTrades([a, b]).map((c) => c.trade.id)).toEqual([b.id, a.id]);
  });
  it('knows on which side a stop belongs', () => {
    expect(stopIsValid('long', 100, 99)).toBe(true);
    expect(stopIsValid('long', 100, 100)).toBe(false);
    expect(stopIsValid('short', 100, 99)).toBe(false);
  });
  it('reports each impossible field', () => {
    expect(problems(trade())).toEqual({});
    expect(
      Object.keys(
        problems(trade({ symbol: ' ', qty: 0, stop: 101, closedAt: '2026-12-01T09:59' })),
      ).sort(),
    ).toEqual(['closedAt', 'qty', 'stop', 'symbol']);
    expect(problems(trade({ exit: null })).exit).toBeTruthy();
    expect(problems(trade({ closedAt: null })).closedAt).toBeTruthy();
    expect(problems(trade({ entry: NaN })).entry).toBeTruthy();
  });
  it('rejects dates that do not exist', () => {
    expect(toMinutes('2026-02-29T10:00')).toBeNull();
    expect(toMinutes('2028-02-29T10:00')).not.toBeNull();
    expect(toMinutes('2026-02-28T24:00')).toBeNull();
    expect(weekday('2026-12-25T10:00')).toBe(4);
  });
});

describe('summary', () => {
  it('matches a hand calculation', () => {
    const s = summarize(results(30, -10, -20, 0, 20));
    expect(s).toMatchObject({ count: 5, wins: 2, losses: 2, net: 20, winRate: 0.4 });
    expect(s.averageWin).toBe(25);
    expect(s.averageLoss).toBe(-15);
    expect(s.profitFactor).toBeCloseTo(50 / 30);
    expect(s.perTrade).toBe(4);
    expect(s.averageR).toBeCloseTo(0.8);
    expect(s.worstLosingRun).toBe(2);
  });
  it('leaves what cannot be computed empty instead of showing Infinity or NaN', () => {
    expect(summarize(results(10)).profitFactor).toBeNull();
    expect(summarize([])).toMatchObject({ winRate: null, perTrade: null, averageR: null });
  });
});

describe('drawdown', () => {
  const of = (...nets: number[]) => maxDrawdown(equityCurve(results(...nets), 1000), 1000);
  it('measures from the high to the low, with the day it recovered', () => {
    expect(of(200, -60, -60, 100, 50)).toEqual({
      amount: 120,
      share: 0.1,
      peakAt: '2026-12-01T11:00',
      troughAt: '2026-12-03T11:00',
      recoveredAt: '2026-12-05T11:00',
    });
  });
  it('counts a fall from the starting balance and stays open until it recovers', () => {
    expect(of(-100, 50)).toMatchObject({
      amount: 100,
      share: 0.1,
      peakAt: null,
      recoveredAt: null,
    });
  });
  it('picks the deepest by share, and does not mark a later fall as recovered', () => {
    expect(of(-50, 100, -80, -80, 10)).toMatchObject({ amount: 160, recoveredAt: null });
  });
  it('is null when the balance only rises', () => {
    expect(of(1, 2, 3)).toBeNull();
  });
  it('agrees with checking every pair of points', () => {
    const random = seededRandom(5);
    for (let run = 0; run < 200; run++) {
      const nets = Array.from({ length: 25 }, () => Math.round(random() * 60 - 30));
      const curve = equityCurve(results(...nets), 1000);
      const all = [1000, ...curve.map((p) => p.balance)];
      let worst = 0;
      for (let i = 0; i < all.length; i++)
        for (let j = i; j < all.length; j++) worst = Math.max(worst, (all[i] - all[j]) / all[i]);
      expect(maxDrawdown(curve, 1000)?.share ?? 0).toBeCloseTo(worst, 12);
    }
  });
});

describe('edge', () => {
  const repeat = (pattern: number[], times: number) => Array(times).fill(pattern).flat();
  it('does not judge a small sample', () => {
    expect(edgeOf(repeat([2, -1], 5))).toMatchObject({ verdict: 'too-few', low: null, mean: 0.5 });
    expect(edgeOf([])).toMatchObject({ verdict: 'too-few', mean: null });
  });
  it('tells a clear edge, a clear loss and luck apart', () => {
    expect(edgeOf(repeat([2, -1], 60)).verdict).toBe('edge');
    expect(edgeOf(repeat([1, -1, -1], 60)).verdict).toBe('losing');
    expect(edgeOf(repeat([1.1, -1], 15)).verdict).toBe('unclear');
  });
  it('gives the same answer for the same trades', () => {
    const rs = repeat([1.7, -1, 0.4], 20);
    expect(edgeOf(rs)).toEqual(edgeOf(rs));
  });
  it('is close to the textbook interval when the sample is large', () => {
    const rs = repeat([2, -1], 200);
    const { low, high, mean } = edgeOf(rs);
    const half = (1.96 * 1.5) / Math.sqrt(400);
    expect(low).toBeCloseTo(mean! - half, 1);
    expect(high).toBeCloseTo(mean! + half, 1);
  });
});

describe('histogram', () => {
  it('counts every trade once, with the outliers at the ends', () => {
    const bins = rHistogram([-9, -1, -0.99999999, 0, 0.49, 4, 12]);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(7);
    expect(bins[0].count).toBe(1);
    expect(bins.at(-1)!.count).toBe(2);
    expect(bins.find((b) => b.from === -1)!.count).toBe(2);
    expect(bins.find((b) => b.from === 0)!.count).toBe(2);
  });
});

describe('breakdown', () => {
  const win = (patch: Partial<Trade>) => trade({ ...patch, exit: 110 });
  const loss = (patch: Partial<Trade>) => trade({ ...patch, exit: 95 });
  it('counts a trade under each of its tags', () => {
    const closed = closedTrades([win({ tags: ['a', 'b'] }), loss({ tags: ['b'] }), win({})]);
    expect(breakdown(closed, 'tag').map((g) => [g.label, g.count, g.net])).toEqual([
      ['No tag', 1, 100],
      ['a', 1, 100],
      ['b', 2, 50],
    ]);
  });
  it('keeps time groups in time order', () => {
    const closed = closedTrades([
      win({ openedAt: '2026-12-04T10:00', closedAt: '2026-12-04T10:05' }),
      loss({ openedAt: '2026-12-07T03:00', closedAt: '2026-12-09T03:00' }),
    ]);
    expect(breakdown(closed, 'weekday').map((g) => g.label)).toEqual(['Monday', 'Friday']);
    expect(breakdown(closed, 'hour').map((g) => g.label)).toEqual([
      '03:00 to 06:00',
      '09:00 to 12:00',
    ]);
    expect(breakdown(closed, 'hold').map((g) => g.label)).toEqual([
      'Under 15 minutes',
      'A day or longer',
    ]);
  });
  it('leaves out every trade that matches any rule', () => {
    const closed = closedTrades([win({ tags: ['a:b'] }), win({ symbol: 'X' }), win({})]);
    expect(without(closed, new Set(['tag:a:b', 'symbol:X']))).toHaveLength(1);
    expect(without(closed, new Set())).toHaveLength(3);
    expect(without(closed, new Set(['tag:']))).toHaveLength(1);
    expect(groupLabel('tag:a:b')).toBe('a:b');
  });
  it('never calls holding time a habit: it is only known after the exit', () => {
    const quick = { closedAt: '2026-12-01T10:05' };
    const closed = closedTrades([
      ...Array.from({ length: 10 }, () => loss({ ...quick, tags: ['late'] })),
      ...Array.from({ length: 10 }, () => win({})),
    ]);
    expect(biggestLeaks(closed).map((g) => g.id)).toEqual(['tag:late']);
  });
  it('ignores groups that are too small', () => {
    expect(biggestLeaks(closedTrades([loss({ tags: ['x'] }), win({})]))).toEqual([]);
  });
  it('R values skip trades without a stop', () => {
    expect(rValues(closedTrades([win({}), win({ stop: null })]))).toEqual([2]);
  });
});
