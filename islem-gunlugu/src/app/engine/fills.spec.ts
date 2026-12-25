import { tradesFromFills, type Fill } from './fills';
import { seededRandom } from './stats';
import { fromMinutes, netOf } from './trade';

const fill = (
  action: 'buy' | 'sell',
  qty: number,
  price: number,
  minute: number,
  fee = 0,
  symbol = 'ABC',
): Fill => ({
  symbol,
  action,
  qty,
  price,
  fee,
  at: fromMinutes(29_000_000 + minute),
  pointValue: 1,
});

describe('trades from fills', () => {
  it('averages scaling in and out into one trade', () => {
    const [t, ...rest] = tradesFromFills([
      fill('buy', 1, 100, 0, 1),
      fill('buy', 3, 104, 1, 1),
      fill('sell', 2, 110, 2, 1),
      fill('sell', 2, 106, 3, 1),
    ]);
    expect(rest).toEqual([]);
    expect(t).toMatchObject({ side: 'long', qty: 4, entry: 103, exit: 108, fees: 4 });
    expect(t.closedAt).toBe(fromMinutes(29_000_003));
  });
  it('splits an order that flips the position, with its fee', () => {
    const [long, short] = tradesFromFills([
      fill('buy', 1, 100, 0),
      fill('sell', 4, 110, 1, 4),
      fill('buy', 3, 100, 2),
    ]);
    expect(long).toMatchObject({ side: 'long', qty: 1, exit: 110, fees: 1 });
    expect(short).toMatchObject({ side: 'short', qty: 3, entry: 110, exit: 100, fees: 3 });
  });
  it('separates the closed part from what is still open', () => {
    const [closed, open] = tradesFromFills([fill('buy', 4, 100, 0, 4), fill('sell', 1, 120, 1, 1)]);
    expect(closed).toMatchObject({ qty: 1, exit: 120, fees: 2 });
    expect(open).toMatchObject({ qty: 3, entry: 100, exit: null, closedAt: null, fees: 3 });
  });
  it('is flat after 0.1 + 0.2 - 0.3', () => {
    const trades = tradesFromFills([
      fill('buy', 0.1, 10, 0),
      fill('buy', 0.2, 10, 1),
      fill('sell', 0.3, 11, 2),
    ]);
    expect(trades).toHaveLength(1);
    expect(trades[0].closedAt).not.toBeNull();
  });
  it('keeps symbols apart', () => {
    const trades = tradesFromFills([fill('buy', 1, 10, 0, 0, 'A'), fill('sell', 1, 20, 1, 0, 'B')]);
    expect(trades.map((t) => [t.symbol, t.side, t.exit])).toEqual([
      ['A', 'long', null],
      ['B', 'short', null],
    ]);
  });
  it('always adds up to the cash that moved, over 300 random histories', () => {
    const random = seededRandom(9);
    for (let run = 0; run < 300; run++) {
      const fills: Fill[] = [];
      let position = 0;
      let cash = 0;
      const push = (action: 'buy' | 'sell', qty: number, i: number) => {
        const f = fill(
          action,
          qty,
          50 + Math.round(random() * 1000) / 10,
          i,
          Math.round(random() * 30) / 10,
        );
        fills.push(f);
        position += action === 'buy' ? qty : -qty;
        cash += (action === 'buy' ? -1 : 1) * qty * f.price - f.fee;
      };
      const count = 2 + Math.floor(random() * 20);
      for (let i = 0; i < count; i++)
        push(random() < 0.5 ? 'buy' : 'sell', 1 + Math.floor(random() * 9), i);
      if (position !== 0) push(position > 0 ? 'sell' : 'buy', Math.abs(position), count);
      const trades = tradesFromFills(fills);
      expect(trades.every((t) => t.exit !== null)).toBe(true);
      expect(trades.reduce((sum, t) => sum + netOf(t, t.exit!), 0)).toBeCloseTo(cash, 5);
    }
  });
});
