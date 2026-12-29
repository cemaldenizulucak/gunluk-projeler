/** Prices as columns. All times are the open time of the bar, in UTC milliseconds. */
export interface Candles {
  time: Float64Array;
  open: Float64Array;
  high: Float64Array;
  low: Float64Array;
  close: Float64Array;
  volume: Float64Array;
}

export type Kind =
  | 'number' | 'open' | 'high' | 'low' | 'close' | 'volume'
  | 'sma' | 'ema' | 'highest' | 'lowest' | 'bbUpper' | 'bbLower'
  | 'rsi' | 'macd' | 'macdSignal' | 'atr' | 'volumeSma';

export interface Operand { kind: Kind; args: number[] }
export type Op = 'above' | 'below' | 'crossesAbove' | 'crossesBelow';
export interface Rule { left: Operand; op: Op; right: Operand }
export interface RuleSet { match: 'all' | 'any'; rules: Rule[] }

export interface Setup {
  direction: 'long' | 'short';
  entry: RuleSet;
  exit: RuleSet;
  /** Percent away from the entry price, or null when not used. */
  stop: number | null;
  target: number | null;
  cash: number;
  /** Percent of the account put into each trade. */
  size: number;
  /** Percent of the traded amount, charged on entry and on exit. */
  fee: number;
  /** Percent by which market orders fill at a worse price. */
  slippage: number;
}

export type ExitReason = 'rule' | 'stop' | 'target' | 'end' | 'broke';

export interface Trade {
  entryBar: number;
  exitBar: number;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  /** After fees and slippage. */
  profit: number;
  /** Profit as a share of the amount put into the trade. */
  profitShare: number;
  costs: number;
  reason: ExitReason;
}

export interface Stats {
  finalEquity: number;
  totalReturn: number;
  /** Null when the test is shorter than 90 days. */
  yearlyReturn: number | null;
  holdReturn: number;
  maxDrawdown: number;
  sharpe: number | null;
  trades: number;
  winRate: number | null;
  /** Null without trades, Infinity without losing trades. */
  profitFactor: number | null;
  exposure: number;
  costs: number;
}

export interface Result {
  /** First bar of the test, and the bar after the last one. */
  from: number;
  to: number;
  trades: Trade[];
  /** Account value at each close, index 0 is bar `from`. */
  equity: Float64Array;
  hold: Float64Array;
  stats: Stats;
}
