/**
 * Position sizing and risk maths. Pure functions, no Angular: easy to unit test.
 *
 * Model: you risk a fixed amount of your balance on one trade. The distance from
 * entry to stop loss (plus trading fees on both legs) decides how many units you
 * can buy or sell so that hitting the stop costs exactly that amount.
 */

export type Direction = 'long' | 'short';
export type RiskMode = 'percent' | 'amount';

export interface Target {
  price: number;
  /** Share of the position closed at this target, in percent (all targets sum to 100). */
  closePct: number;
}

export interface TradeInput {
  balance: number;
  riskMode: RiskMode;
  /** Percent of balance (riskMode = percent) or a fixed amount (riskMode = amount). */
  riskValue: number;
  entry: number;
  stop: number;
  targets: Target[];
  leverage: number;
  /** Taker fee per side, in percent (0.05 = 0.05 %). */
  feePct: number;
  /** Smallest tradable quantity step (0 = no rounding). */
  qtyStep: number;
}

export interface TargetResult extends Target {
  qty: number;
  rMultiple: number;
  /** Net profit for this slice after fees. */
  profit: number;
}

export interface TradeResult {
  direction: Direction;
  riskAmount: number;
  stopDistance: number;
  stopDistancePct: number;
  /** Quantity before rounding to the step. */
  rawQty: number;
  qty: number;
  notional: number;
  margin: number;
  /** Loss if the stop is hit with the rounded quantity, fees included. */
  lossAtStop: number;
  feesAtStop: number;
  liquidationPrice: number | null;
  targets: TargetResult[];
  /** Weighted reward : risk over all targets (null when there are no targets). */
  rewardRisk: number | null;
  totalProfit: number;
  warnings: string[];
}

/** Maintenance margin rate used for the liquidation estimate (0.5 %). */
export const MAINTENANCE_MARGIN = 0.005;

export const DEFAULT_INPUT: TradeInput = {
  balance: 10_000,
  riskMode: 'percent',
  riskValue: 1,
  entry: 100,
  stop: 95,
  targets: [{ price: 110, closePct: 100 }],
  leverage: 5,
  feePct: 0.05,
  qtyStep: 0.001,
};

export function directionOf(entry: number, stop: number): Direction {
  return stop < entry ? 'long' : 'short';
}

export function riskAmountOf(
  input: Pick<TradeInput, 'balance' | 'riskMode' | 'riskValue'>,
): number {
  return input.riskMode === 'percent' ? (input.balance * input.riskValue) / 100 : input.riskValue;
}

/** Rounds down to the step so the real risk never exceeds the plan. */
export function roundDownToStep(value: number, step: number): number {
  if (!(step > 0)) return value;
  // Count whole steps (with a tiny epsilon against 0.3 / 0.1 = 2.9999… float noise),
  // then print with the step's own number of decimals.
  const steps = Math.floor(value / step + 1e-9);
  const text = String(step);
  const decimals = text.includes('e-')
    ? Number(text.split('e-')[1])
    : (text.split('.')[1] ?? '').length;
  return Number((steps * step).toFixed(Math.min(12, decimals)));
}

/** Estimated isolated-margin liquidation price (ignores funding). Null at 1x. */
export function liquidationPrice(
  entry: number,
  leverage: number,
  direction: Direction,
): number | null {
  if (leverage <= 1) return null;
  const move = 1 / leverage - MAINTENANCE_MARGIN;
  return direction === 'long' ? entry * (1 - move) : entry * (1 + move);
}

/** Input problems that make a calculation impossible. Empty list = OK. */
export function validateTrade(input: TradeInput): string[] {
  const errors: string[] = [];
  if (!(input.balance > 0)) errors.push('Account balance must be greater than 0.');
  if (!(input.riskValue > 0)) errors.push('Risk must be greater than 0.');
  if (input.riskMode === 'percent' && input.riskValue > 100)
    errors.push('Risk cannot be more than 100 %.');
  if (input.riskMode === 'amount' && input.riskValue > input.balance)
    errors.push('Risk amount cannot be larger than the balance.');
  if (!(input.entry > 0)) errors.push('Entry price must be greater than 0.');
  if (!(input.stop > 0)) errors.push('Stop loss must be greater than 0.');
  if (input.entry > 0 && input.entry === input.stop)
    errors.push('Stop loss must differ from the entry price.');
  if (!(input.leverage >= 1)) errors.push('Leverage must be at least 1x.');
  if (input.feePct < 0 || input.feePct >= 5) errors.push('Fee must be between 0 % and 5 %.');
  if (input.qtyStep < 0) errors.push('Quantity step cannot be negative.');

  if (input.entry > 0 && input.stop > 0 && input.entry !== input.stop) {
    const dir = directionOf(input.entry, input.stop);
    input.targets.forEach((t, i) => {
      const wrongSide = dir === 'long' ? t.price <= input.entry : t.price >= input.entry;
      if (!(t.price > 0) || wrongSide)
        errors.push(
          `Target ${i + 1} must be ${dir === 'long' ? 'above' : 'below'} the entry for a ${dir}.`,
        );
    });
  }
  if (input.targets.length) {
    const sum = input.targets.reduce((s, t) => s + t.closePct, 0);
    if (input.targets.some((t) => !(t.closePct > 0)))
      errors.push('Each target must close more than 0 %.');
    else if (Math.abs(sum - 100) > 0.001)
      errors.push(`Target close shares must add up to 100 % (now ${round(sum, 2)} %).`);
  }
  return errors;
}

/** Full calculation. Call validateTrade first; this assumes valid input. */
export function calculate(input: TradeInput): TradeResult {
  const direction = directionOf(input.entry, input.stop);
  const fee = input.feePct / 100;
  const riskAmount = riskAmountOf(input);
  const stopDistance = Math.abs(input.entry - input.stop);
  const stopDistancePct = (stopDistance / input.entry) * 100;

  // Loss per unit at the stop = price move + fee on the entry leg + fee on the exit leg.
  const lossPerUnit = stopDistance + fee * (input.entry + input.stop);
  const rawQty = riskAmount / lossPerUnit;
  const qty = roundDownToStep(rawQty, input.qtyStep);

  const notional = qty * input.entry;
  const margin = notional / input.leverage;
  const feesAtStop = qty * fee * (input.entry + input.stop);
  const lossAtStop = qty * stopDistance + feesAtStop;
  const liq = liquidationPrice(input.entry, input.leverage, direction);

  const targets: TargetResult[] = input.targets.map((t) => {
    const part = (qty * t.closePct) / 100;
    const move = Math.abs(t.price - input.entry);
    return {
      ...t,
      qty: part,
      rMultiple: move / stopDistance,
      profit: part * move - part * fee * (input.entry + t.price),
    };
  });
  const totalProfit = targets.reduce((s, t) => s + t.profit, 0);
  const rewardRisk = targets.length && lossAtStop > 0 ? totalProfit / lossAtStop : null;

  const warnings: string[] = [];
  if (qty === 0)
    warnings.push(
      'The quantity step is larger than the size you can afford. Lower the step or raise the risk.',
    );
  if (margin > input.balance)
    warnings.push('Required margin is larger than your balance. Raise leverage or reduce risk.');
  if (liq !== null && (direction === 'long' ? input.stop <= liq : input.stop >= liq))
    warnings.push(
      'Your stop is beyond the estimated liquidation price: you would be liquidated before the stop. Lower the leverage.',
    );
  if (input.riskMode === 'percent' ? input.riskValue > 2 : riskAmount > input.balance * 0.02)
    warnings.push('Risking more than 2 % of the account on one trade is aggressive.');
  if (rewardRisk !== null && rewardRisk < 1)
    warnings.push('Reward is smaller than risk (R:R below 1).');

  return {
    direction,
    riskAmount,
    stopDistance,
    stopDistancePct,
    rawQty,
    qty,
    notional,
    margin,
    lossAtStop,
    feesAtStop,
    liquidationPrice: liq,
    targets,
    rewardRisk,
    totalProfit,
    warnings,
  };
}

export interface LadderRow {
  riskPct: number;
  riskAmount: number;
  qty: number;
  notional: number;
  margin: number;
}

/** Same trade at several risk levels, for a quick "what if" table. */
export function riskLadder(input: TradeInput, levels = [0.25, 0.5, 1, 2, 3, 5]): LadderRow[] {
  return levels.map((riskPct) => {
    const r = calculate({ ...input, riskMode: 'percent', riskValue: riskPct });
    return {
      riskPct,
      riskAmount: r.riskAmount,
      qty: r.qty,
      notional: r.notional,
      margin: r.margin,
    };
  });
}

export function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Price formatting that keeps precision for cheap coins (0.00001234) and stays short for big ones. */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8;
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function formatQty(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

export function formatMoney(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '–';
  return value.toLocaleString('en-US', { style: 'currency', currency, maximumFractionDigits: 2 });
}
