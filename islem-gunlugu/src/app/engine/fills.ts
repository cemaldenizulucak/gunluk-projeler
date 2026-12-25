import type { Side, TradeDraft, WallTime } from './trade';

export interface Fill {
  symbol: string;
  action: 'buy' | 'sell';
  qty: number;
  price: number;
  fee: number;
  at: WallTime;
  pointValue: number;
}

interface Position {
  side: Side;
  openedAt: WallTime;
  pointValue: number;
  inQty: number;
  inValue: number;
  inFees: number;
  outQty: number;
  outValue: number;
  outFees: number;
  lastExit: WallTime;
}

/** 0.1 + 0.2 - 0.3 is not 0, so "flat" needs a tolerance relative to the size traded. */
const isZero = (qty: number, scale: number) => Math.abs(qty) <= scale * 1e-9;

/** Drops the noise that averaging adds: 1.1000000000000003 → 1.1. */
const tidy = (n: number) => Number(n.toPrecision(12));

function draft(p: Position, symbol: string, qty: number, fees: number): TradeDraft {
  return {
    symbol,
    side: p.side,
    qty: tidy(qty),
    entry: tidy(p.inValue / p.inQty),
    exit: null,
    stop: null,
    fees: tidy(fees),
    pointValue: p.pointValue,
    openedAt: p.openedAt,
    closedAt: null,
    tags: [],
    note: '',
  };
}

function closedPart(p: Position, symbol: string): TradeDraft {
  const fees = p.inFees * (p.outQty / p.inQty) + p.outFees;
  return {
    ...draft(p, symbol, p.outQty, fees),
    exit: tidy(p.outValue / p.outQty),
    closedAt: p.lastExit,
  };
}

/**
 * Turns broker fills into round trips: a trade starts when a position opens and ends when it is
 * flat again, however many orders that took. One order can also flip a position from long to short;
 * it is then split, with its fee, between the trade it closes and the one it opens.
 */
export function tradesFromFills(fills: readonly Fill[]): TradeDraft[] {
  const ordered = [...fills].sort((a, b) => a.at.localeCompare(b.at));
  const open = new Map<string, Position>();
  const out: TradeDraft[] = [];

  const start = (f: Fill, qty: number): Position => ({
    side: f.action === 'buy' ? 'long' : 'short',
    openedAt: f.at,
    pointValue: f.pointValue,
    inQty: qty,
    inValue: qty * f.price,
    inFees: f.fee * (qty / f.qty),
    outQty: 0,
    outValue: 0,
    outFees: 0,
    lastExit: f.at,
  });

  for (const f of ordered) {
    const p = open.get(f.symbol);
    if (!p) {
      open.set(f.symbol, start(f, f.qty));
      continue;
    }
    if ((f.action === 'buy') === (p.side === 'long')) {
      p.inQty += f.qty;
      p.inValue += f.qty * f.price;
      p.inFees += f.fee;
      continue;
    }
    const held = p.inQty - p.outQty;
    const flat = isZero(f.qty - held, p.inQty);
    const closing = flat ? held : Math.min(f.qty, held);
    p.outQty += closing;
    p.outValue += closing * f.price;
    p.outFees += flat ? f.fee : f.fee * (closing / f.qty);
    p.lastExit = f.at;
    if (!flat && f.qty < held) continue;
    out.push(closedPart(p, f.symbol));
    if (flat) open.delete(f.symbol);
    else open.set(f.symbol, start(f, f.qty - held));
  }

  for (const [symbol, p] of open) {
    if (p.outQty > 0) out.push(closedPart(p, symbol));
    const rest = p.inQty - p.outQty;
    out.push(draft(p, symbol, rest, p.inFees * (rest / p.inQty)));
  }
  return out.sort((a, b) => a.openedAt.localeCompare(b.openedAt));
}
