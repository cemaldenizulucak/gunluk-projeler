export type Side = 'long' | 'short';

/** A wall-clock time, `YYYY-MM-DDTHH:mm`, exactly as the trader or the broker wrote it. */
export type WallTime = string;

export interface Trade {
  id: string;
  symbol: string;
  side: Side;
  qty: number;
  entry: number;
  /** Empty while the position is open. */
  exit: number | null;
  /** The stop at the moment of entry. Without it there is no R. */
  stop: number | null;
  fees: number;
  /** Money made per unit when price moves by 1. For stocks and spot crypto this is 1. */
  pointValue: number;
  openedAt: WallTime;
  closedAt: WallTime | null;
  tags: string[];
  note: string;
}

export type TradeDraft = Omit<Trade, 'id'>;

export interface ClosedTrade {
  trade: Trade;
  closedAt: WallTime;
  net: number;
  /** Net result divided by the money at risk on entry. */
  r: number | null;
  minutes: number;
}

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Minutes since 1970 on the trader's own clock, or null when the text is not a real date. */
export function toMinutes(at: string): number | null {
  const m = WALL_TIME.exec(at);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (h > 23 || mi > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi);
  const date = new Date(ms);
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return ms / 60_000;
}

export function fromMinutes(minutes: number): WallTime {
  return new Date(minutes * 60_000).toISOString().slice(0, 16);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(at: string): number {
  return (new Date(`${at.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** A stop only limits a loss when it sits on the losing side of the entry. */
export function stopIsValid(side: Side, entry: number, stop: number): boolean {
  return side === 'long' ? stop < entry : stop > entry;
}

export function riskOf(
  t: Pick<Trade, 'side' | 'entry' | 'stop' | 'qty' | 'pointValue'>,
): number | null {
  if (t.stop === null || !stopIsValid(t.side, t.entry, t.stop)) return null;
  return Math.abs(t.entry - t.stop) * t.qty * t.pointValue;
}

export function netOf(
  t: Pick<Trade, 'side' | 'entry' | 'qty' | 'pointValue' | 'fees'>,
  exit: number,
): number {
  const move = t.side === 'long' ? exit - t.entry : t.entry - exit;
  return move * t.qty * t.pointValue - t.fees;
}

/** The closed trades, oldest exit first. Open positions have no result yet, so they are left out. */
export function closedTrades(trades: readonly Trade[]): ClosedTrade[] {
  const out: ClosedTrade[] = [];
  for (const trade of trades) {
    if (trade.exit === null || trade.closedAt === null) continue;
    const net = netOf(trade, trade.exit);
    const risk = riskOf(trade);
    out.push({
      trade,
      closedAt: trade.closedAt,
      net,
      r: risk ? net / risk : null,
      minutes: (toMinutes(trade.closedAt) ?? 0) - (toMinutes(trade.openedAt) ?? 0),
    });
  }
  return out.sort(
    (a, b) =>
      a.closedAt.localeCompare(b.closedAt) || a.trade.openedAt.localeCompare(b.trade.openedAt),
  );
}

/** Problems that would make the numbers wrong, by field. An empty object means the trade is fine. */
export function problems(t: TradeDraft): Partial<Record<keyof TradeDraft, string>> {
  const out: Partial<Record<keyof TradeDraft, string>> = {};
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  if (!t.symbol.trim()) out.symbol = 'Enter a symbol.';
  if (!positive(t.qty)) out.qty = 'Enter a size above 0.';
  if (!positive(t.entry)) out.entry = 'Enter a price above 0.';
  if (!positive(t.pointValue)) out.pointValue = 'Enter a value above 0.';
  if (!Number.isFinite(t.fees)) out.fees = 'Enter the fees, or 0.';
  if (t.exit !== null && !positive(t.exit)) out.exit = 'Enter a price above 0.';
  if (t.stop !== null) {
    if (!positive(t.stop)) out.stop = 'Enter a price above 0.';
    else if (positive(t.entry) && !stopIsValid(t.side, t.entry, t.stop)) {
      out.stop =
        t.side === 'long'
          ? 'The stop of a long trade is below the entry.'
          : 'The stop of a short trade is above the entry.';
    }
  }
  const opened = toMinutes(t.openedAt);
  if (opened === null) out.openedAt = 'Enter a date and time.';
  if (t.closedAt !== null) {
    const closed = toMinutes(t.closedAt);
    if (closed === null) out.closedAt = 'Enter a date and time.';
    else if (opened !== null && closed < opened) out.closedAt = 'The exit is before the entry.';
    if (t.exit === null) out.exit = 'Add the exit price, or clear the exit time.';
  } else if (t.exit !== null) {
    out.closedAt = 'Add the exit time, or clear the exit price.';
  }
  return out;
}

export function cleanTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const tag of tags) {
    const clean = tag.trim().replace(/\s+/g, ' ').toLowerCase();
    if (clean) seen.add(clean);
  }
  return [...seen];
}
