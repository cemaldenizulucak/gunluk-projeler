import { PRESETS } from '../data/presets';
import { sampleCandles } from '../data/sample';
import { backtest } from './backtest';
import { listParams, MIN_TRADES, rank, splitAt, steps, suggestRange, sweep, withParams, type Cell } from './sweep';

const [cross, breakout] = PRESETS.map((p) => p.setup) as [typeof PRESETS[0]['setup'], typeof PRESETS[0]['setup']];

describe('parameters', () => {
  it('treats the same average in entry and exit as one setting', () => {
    const params = listParams(cross);
    expect(params.map((p) => [p.label, p.places.length])).toEqual([['Simple average (now 20)', 2], ['Simple average (now 50)', 2]]);
    const next = withParams(cross, [[params[0]!, 50], [params[1]!, 20]]);
    for (const set of [next.entry, next.exit]) expect([set.rules[0]!.left.args, set.rules[0]!.right.args]).toEqual([[50], [20]]);
    expect(cross.entry.rules[0]!.left.args).toEqual([20]);
  });

  it('offers the stop only when it is on', () => {
    expect(listParams(breakout).map((p) => p.id)).toContain('stop');
    expect(listParams({ ...breakout, stop: null }).map((p) => p.id)).not.toContain('stop');
  });

  it('makes even steps without rounding noise', () => {
    expect(steps(0.1, 0.5, 0.1)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
    expect(steps(5, 4, 1)).toEqual([]);
    for (const p of [...listParams(cross), ...listParams(breakout)]) {
      const r = suggestRange(p);
      expect(steps(r.from, r.to, r.step)).toContain(p.value);
    }
  });
});

describe('sweep', () => {
  it('gives each part exactly what a single test on that part gives', () => {
    const candles = sampleCandles(900);
    const [x, y] = listParams(cross);
    const cells = [...sweep({ candles, setup: cross, x: { param: x!, values: [10, 20] }, y: { param: y!, values: [40, 50, 60] } })];
    expect(cells.map((c) => [c.x, c.y])).toEqual([[10, 40], [20, 40], [10, 50], [20, 50], [10, 60], [20, 60]]);
    const split = splitAt(900);
    expect(cells[3]!.first).toEqual(backtest(candles, cross, { from: 0, to: split }).stats);
    expect(cells[3]!.last).toEqual(backtest(candles, cross, { from: split, to: 900 }).stats);
  });

  it('chooses by the first part only and ignores settings with few trades', () => {
    const cell = (x: number, first: number, trades: number, last: number) =>
      ({ x, y: null, first: { totalReturn: first, trades }, last: { totalReturn: last, trades: 9 } }) as Cell;
    const cells = [cell(1, 0.2, 10, -0.1), cell(2, 0.9, MIN_TRADES - 1, 0.5), cell(3, 0.1, 10, 0.3)];
    const { best, placeLater } = rank(cells, 'totalReturn');
    expect(best.map((c) => c.x)).toEqual([1, 3]);
    expect(placeLater(best[0]!)).toBe(3);
  });
});
