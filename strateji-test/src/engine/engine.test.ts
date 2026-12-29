import { fromRows } from '../data/candles';
import { PRESETS } from '../data/presets';
import { sampleCandles, seeded } from '../data/sample';
import { backtest } from './backtest';
import { compute, KINDS, makeOperand } from './indicators';
import { signals } from './signals';
import { maxDrawdown } from './stats';
import type { Candles, Kind, Setup } from './types';

const DAY = 86_400_000;
/** Bars as [open, high, low, close]. */
const bars = (rows: number[][]) => fromRows(rows.map((r, i) => [i * DAY, ...r, 1]));
const flat = (closes: number[]) => bars(closes.map((c) => [c, c, c, c]));
const num = (v: number) => ({ kind: 'number' as const, args: [v] });
const close = { kind: 'close' as const, args: [] };
const never = { match: 'any' as const, rules: [] };
const free: Setup = {
  direction: 'long', entry: { match: 'all', rules: [{ left: close, op: 'above', right: num(100) }] }, exit: never,
  stop: null, target: null, cash: 1000, size: 100, fee: 0, slippage: 0,
};
const slice = (c: Candles, to: number) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.slice(0, to)])) as unknown as Candles;

describe('indicators', () => {
  const c = sampleCandles(400);
  const plain = (len: number, at: number) => c.close.slice(at - len + 1, at + 1);
  const mean = (v: Float64Array) => v.reduce((a, b) => a + b, 0) / v.length;

  it('matches the definition of the simple average and starts with a full window', () => {
    const line = compute(c, { kind: 'sma', args: [20] });
    expect(line[18]).toBeNaN();
    for (const i of [19, 200, 399]) expect(line[i]).toBeCloseTo(mean(plain(20, i)), 8);
  });

  it('starts the exponential average from the simple one', () => {
    const line = compute(flat([1, 2, 3, 4, 5]), { kind: 'ema', args: [3] });
    expect([...line]).toEqual([NaN, NaN, 2, 3, 4]);
  });

  it('puts Bollinger bands at the population deviation', () => {
    const line = compute(c, { kind: 'bbUpper', args: [20, 2] });
    const part = plain(20, 300);
    const m = mean(part);
    expect(line[300]).toBeCloseTo(m + 2 * Math.sqrt(mean(part.map((v) => (v - m) ** 2))), 8);
  });

  it('leaves the current bar out of highest and lowest', () => {
    for (const len of [1, 7, 20]) {
      const high = compute(c, { kind: 'highest', args: [len] });
      const low = compute(c, { kind: 'lowest', args: [len] });
      expect(high[len - 1]).toBeNaN();
      for (let i = len; i < 400; i++) {
        expect(high[i]).toBe(Math.max(...c.high.slice(i - len, i)));
        expect(low[i]).toBe(Math.min(...c.low.slice(i - len, i)));
      }
    }
  });

  it('computes RSI with Wilder’s smoothing', () => {
    // Changes: +2, −1, +2, −2. Averages over 2: up 1, 1.5, 0.75 and down 0.5, 0.25, 1.125.
    const line = compute(flat([10, 12, 11, 13, 11]), { kind: 'rsi', args: [2] });
    expect(line[1]).toBeNaN();
    expect(line[2]).toBeCloseTo((100 * 1) / 1.5, 8);
    expect(line[3]).toBeCloseTo((100 * 1.5) / 1.75, 8);
    expect(line[4]).toBeCloseTo((100 * 0.75) / 1.875, 8);
    expect(compute(flat([5, 5, 5, 5]), { kind: 'rsi', args: [2] })[3]).toBe(50);
  });

  it('counts gaps in the true range', () => {
    const line = compute(bars([[10, 11, 9, 10], [15, 16, 14, 15], [15, 16, 14, 15]]), { kind: 'atr', args: [2] });
    expect(line[2]).toBe((6 + 2) / 2);
  });
});

describe('signals', () => {
  it('fires a cross only on the bar where it happens', () => {
    const c = flat([1, 3, 3, 1, 2, 3]);
    const set = (op: 'crossesAbove' | 'crossesBelow') => ({ match: 'all' as const, rules: [{ left: close, op, right: num(2) }] });
    const line = (o: Parameters<typeof compute>[1]) => compute(c, o);
    expect([...signals(set('crossesAbove'), line, 6)]).toEqual([0, 1, 0, 0, 0, 1]);
    expect([...signals(set('crossesBelow'), line, 6)]).toEqual([0, 0, 0, 1, 0, 0]);
  });

  it('does not mistake rounding errors for a cross', () => {
    const c = flat(Array(200).fill(0.1));
    const rules = [{ left: { kind: 'sma' as const, args: [7] }, op: 'above' as const, right: { kind: 'sma' as const, args: [30] } }];
    for (const rule of [rules, [{ ...rules[0]!, op: 'below' as const }]]) {
      expect(signals({ match: 'all', rules: rule }, (o) => compute(c, o), 200).some(Boolean)).toBe(false);
    }
  });
});

describe('backtest', () => {
  it('fills at the open after the signal', () => {
    const c = bars([[90, 90, 90, 90], [90, 101, 90, 101], [110, 120, 105, 115], [115, 121, 115, 121]]);
    const { trades, equity } = backtest(c, free);
    expect(trades).toMatchObject([{ entryBar: 2, entryPrice: 110, exitBar: 3, exitPrice: 121, reason: 'end' }]);
    expect(equity[3]).toBeCloseTo(1100, 8);
  });

  it('closes at the next open when an exit rule is true', () => {
    const c = flat([101, 101, 99, 98, 98]);
    const setup: Setup = { ...free, exit: { match: 'any', rules: [{ left: close, op: 'below', right: num(100) }] } };
    expect(backtest(c, setup).trades).toMatchObject([{ entryBar: 1, exitBar: 3, exitPrice: 98, reason: 'rule' }]);
  });

  it('stops at the stop price, or at the open after a gap', () => {
    const inside = bars([[101, 101, 101, 101], [100, 102, 80, 95], [95, 95, 95, 95]]);
    expect(backtest(inside, { ...free, stop: 10 }).trades[0]).toMatchObject({ exitBar: 1, exitPrice: 90, reason: 'stop' });
    const gap = bars([[101, 101, 101, 101], [100, 102, 99, 100], [70, 75, 60, 72], [72, 72, 72, 72]]);
    expect(backtest(gap, { ...free, stop: 10 }).trades[0]).toMatchObject({ exitBar: 2, exitPrice: 70, reason: 'stop' });
  });

  it('assumes the stop when one bar touches stop and target', () => {
    const c = bars([[101, 101, 101, 101], [100, 130, 80, 100], [100, 100, 100, 100]]);
    expect(backtest(c, { ...free, stop: 10, target: 10 }).trades[0]).toMatchObject({ exitPrice: 90, reason: 'stop' });
    expect(backtest(c, { ...free, target: 10 }).trades[0]!.exitPrice).toBeCloseTo(110, 8);
  });

  it('mirrors stop and target for short trades', () => {
    const setup: Setup = { ...free, direction: 'short' };
    const c = bars([[101, 101, 101, 101], [100, 112, 95, 100], [100, 100, 100, 100]]);
    expect(backtest(c, { ...setup, stop: 10 }).trades[0]!.exitPrice).toBeCloseTo(110, 8);
    const down = bars([[101, 101, 101, 101], [100, 100, 85, 90], [90, 90, 90, 90]]);
    const result = backtest(down, { ...setup, target: 10 });
    expect(result.trades[0]).toMatchObject({ exitPrice: 90, reason: 'target' });
    expect(result.stats.finalEquity).toBeCloseTo(1100, 8);
  });

  it('never lets a short trade lose more than the account', () => {
    const c = bars([[101, 101, 101, 101], [100, 100, 100, 100], [150, 500, 150, 450], [450, 450, 450, 450], [450, 450, 450, 450]]);
    const { trades, stats } = backtest(c, { ...free, direction: 'short', fee: 0.1, slippage: 0.1 });
    expect(trades).toHaveLength(1);
    expect(trades[0]!.reason).toBe('broke');
    expect(stats).toMatchObject({ finalEquity: 0, totalReturn: -1, maxDrawdown: 1 });
  });

  it('charges fees and slippage on both orders', () => {
    const c = flat([101, 100, 100]);
    const { trades, stats } = backtest(c, { ...free, fee: 1, slippage: 2 });
    const quantity = 1000 / (102 * 1.01);
    expect(trades[0]!.quantity).toBeCloseTo(quantity, 10);
    expect(stats.finalEquity).toBeCloseTo(quantity * 98 * 0.99, 8);
    // With flat prices, everything that is lost is costs.
    expect(stats.costs).toBeCloseTo(1000 - stats.finalEquity, 8);
  });

  it('gives the same result as buy and hold for a trade over the whole test', () => {
    const c = sampleCandles(300);
    const always: Setup = { ...free, fee: 0.1, slippage: 0.05, entry: { match: 'all', rules: [{ left: close, op: 'above', right: num(0) }] } };
    const result = backtest(c, always);
    // The strategy buys one bar later, so compare from there.
    const later = backtest(c, always, { from: 1, to: 300 });
    expect(result.stats.finalEquity).toBeCloseTo(later.hold[298]!, 6);
  });

  it.each(PRESETS)('adds up for $name: the account changes by the sum of all profits', ({ setup }) => {
    const { trades, stats } = backtest(sampleCandles(), setup);
    expect(trades.length).toBeGreaterThan(3);
    expect(stats.finalEquity).toBeCloseTo(setup.cash + trades.reduce((s, t) => s + t.profit, 0), 6);
    trades.forEach((t, i) => i && expect(t.entryBar).toBeGreaterThan(trades[i - 1]!.exitBar - 1));
  });

  it('never looks ahead: later prices do not change earlier decisions', () => {
    const full = sampleCandles(600);
    const random = seeded(5);
    const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => k !== 'number');
    for (const { setup } of PRESETS) {
      for (let round = 0; round < 10; round++) {
        const cut = 150 + Math.floor(random() * 400);
        const early = backtest(slice(full, cut), setup);
        const all = backtest(full, setup);
        // The last bar of the short test closes any open trade, so it is left out.
        expect([...all.equity.slice(0, cut - 1)]).toEqual([...early.equity.slice(0, cut - 1)]);
        expect(all.trades.filter((t) => t.exitBar < cut - 1)).toEqual(early.trades.filter((t) => t.exitBar < cut - 1));
      }
    }
    for (const kind of kinds) {
      const operand = makeOperand(kind);
      expect([...compute(slice(full, 333), operand)]).toEqual([...compute(full, operand).slice(0, 333)]);
    }
  });
});

describe('figures', () => {
  it('measures the drop from the highest point, starting money included', () => {
    expect(maxDrawdown(100, Float64Array.of(90, 120, 60, 130))).toBe(0.5);
    expect(maxDrawdown(100, Float64Array.of(75, 80))).toBe(0.25);
  });

  it('leaves out figures that would mean nothing', () => {
    const stats = backtest(flat([50, 50, 50]), free).stats;
    expect(stats).toMatchObject({ trades: 0, winRate: null, profitFactor: null, sharpe: null, yearlyReturn: null, totalReturn: 0 });
  });
});
