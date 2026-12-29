import { indicatorCache, type GetLine } from './indicators';
import { signals } from './signals';
import { computeStats } from './stats';
import type { Candles, ExitReason, Result, Setup, Trade } from './types';

export interface Range { from: number; to: number }

/**
 * Walks through the bars once. A rule is read at the close of a bar and its order fills at the
 * open of the next bar, so a decision never uses a price that was not known yet.
 */
export function backtest(
  candles: Candles,
  setup: Setup,
  { from, to }: Range = { from: 0, to: candles.time.length },
  line: GetLine = indicatorCache(candles),
): Result {
  const { open, high, low, close } = candles;
  const count = candles.time.length;
  const wantsIn = signals(setup.entry, line, count);
  const wantsOut = signals(setup.exit, line, count);
  const side = setup.direction === 'long' ? 1 : -1;
  const fee = setup.fee / 100;
  const slip = setup.slippage / 100;
  /** A buy fills higher and a sell fills lower than the quoted price. */
  const buy = (price: number) => price * (1 + slip);
  const sell = (price: number) => price * (1 - slip);
  const fillIn = side === 1 ? buy : sell;
  const fillOut = side === 1 ? sell : buy;

  const n = Math.max(0, to - from);
  const equity = new Float64Array(n);
  const hold = new Float64Array(n);
  const trades: Trade[] = [];
  let cash = setup.cash;
  let barsHeld = 0;
  let position: { bar: number; price: number; quoted: number; quantity: number; stop: number; target: number; ruin: number } | null = null;
  let order: 'in' | 'out' | null = null;

  const valueAt = (price: number) => (position ? cash + side * position.quantity * (price - position.price) : cash);

  function leave(bar: number, quoted: number, reason: ExitReason) {
    const p = position!;
    // A target is a limit order: it fills at its price or better, without slippage.
    const price = reason === 'target' ? quoted : fillOut(quoted);
    const inFee = p.quantity * p.price * fee;
    const outFee = p.quantity * price * fee;
    // The entry fee has left the account already.
    const after = Math.max(0, cash + side * p.quantity * (price - p.price) - outFee);
    const profit = after - (cash + inFee);
    trades.push({
      entryBar: p.bar, exitBar: bar, entryPrice: p.price, exitPrice: price, quantity: p.quantity,
      profit, profitShare: profit / (p.quantity * p.price),
      costs: inFee + outFee + p.quantity * (Math.abs(p.price - p.quoted) + Math.abs(price - quoted)),
      reason,
    });
    cash = after;
    position = null;
  }

  for (let i = from; i < to; i++) {
    if (order === 'out' && position) leave(i, open[i]!, 'rule');
    else if (order === 'in' && cash > 0) {
      const price = fillIn(open[i]!);
      // The entry fee comes out of the same money, so a 100% trade never spends more than there is.
      const quantity = (cash * setup.size) / 100 / (price * (1 + fee));
      cash -= quantity * price * fee;
      position = {
        bar: i, price, quoted: open[i]!, quantity,
        stop: setup.stop === null ? NaN : price * (1 - (side * setup.stop) / 100),
        target: setup.target === null ? NaN : price * (1 + (side * setup.target) / 100),
        ruin: side === 1 ? NaN : price + cash / quantity,
      };
    }
    order = null;

    if (position) {
      barsHeld++;
      const { stop, target, ruin } = position;
      const first = open[i]!;
      const worst = side === 1 ? low[i]! : high[i]!;
      const best = side === 1 ? high[i]! : low[i]!;
      /** True when `price` is as bad as `level` for this side, or worse. NaN is never reached. */
      const reached = (price: number, level: number) => side * (level - price) >= 0;
      // The order of moves inside a bar is unknown. When both prices were touched, the stop counts.
      if (reached(first, stop)) leave(i, first, 'stop');
      else if (reached(target, first)) leave(i, first, 'target');
      else if (reached(worst, stop)) leave(i, stop, 'stop');
      else if (reached(worst, ruin)) leave(i, Math.max(first, ruin), 'broke');
      else if (reached(target, best)) leave(i, target, 'target');
    }

    if (i === to - 1) {
      if (position) leave(i, close[i]!, 'end');
    } else if (position) {
      if (wantsOut[i]) order = 'out';
    } else if (wantsIn[i]) order = 'in';
    equity[i - from] = valueAt(close[i]!);
  }

  if (n) {
    // The comparison pays the same costs: buy at the first open, sell at the last close.
    const units = setup.cash / (buy(open[from]!) * (1 + fee));
    for (let i = from; i < to; i++) hold[i - from] = units * close[i]!;
    hold[n - 1] = units * sell(close[to - 1]!) * (1 - fee);
  }
  return { from, to, trades, equity, hold, stats: computeStats(candles, from, equity, hold, trades, setup.cash, barsHeld) };
}
