import { cleanTags, problems, type Trade } from './engine/trade';

export const KEYS = { journal: 'afterbell:journal', theme: 'afterbell:theme' } as const;
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY', 'CHF', 'JPY', 'CAD', 'AUD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface Journal {
  trades: Trade[];
  startBalance: number;
  currency: Currency;
  /** True while the journal still holds the invented example trades. */
  sample: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const number = (v: unknown) => (typeof v === 'number' ? v : NaN);
const orNull = <T>(v: unknown, read: (v: unknown) => T) => (v == null ? null : read(v));

function readTrade(v: unknown): Trade | null {
  if (!isRecord(v) || !text(v['id'])) return null;
  const trade: Trade = {
    id: text(v['id']),
    symbol: text(v['symbol']),
    side: v['side'] === 'short' ? 'short' : 'long',
    qty: number(v['qty']),
    entry: number(v['entry']),
    exit: orNull(v['exit'], number),
    stop: orNull(v['stop'], number),
    fees: number(v['fees']),
    pointValue: number(v['pointValue']),
    openedAt: text(v['openedAt']),
    closedAt: orNull(v['closedAt'], text),
    tags: Array.isArray(v['tags']) ? cleanTags(v['tags'].map(text)) : [],
    note: text(v['note']),
  };
  if (v['side'] !== 'short' && v['side'] !== 'long') return null;
  return Object.keys(problems(trade)).length ? null : trade;
}

/** Reads a saved journal. Trades that no longer make sense are dropped and counted. */
export function readJournal(data: unknown): { journal: Journal; dropped: number } | null {
  if (!isRecord(data) || !Array.isArray(data['trades'])) return null;
  const trades: Trade[] = [];
  const ids = new Set<string>();
  for (const raw of data['trades']) {
    const trade = readTrade(raw);
    if (!trade || ids.has(trade.id)) continue;
    ids.add(trade.id);
    trades.push(trade);
  }
  const start = number(data['startBalance']);
  const currency = CURRENCIES.find((c) => c === data['currency']) ?? 'USD';
  return {
    journal: {
      trades,
      startBalance: Number.isFinite(start) && start > 0 ? start : 10_000,
      currency,
      sample: data['sample'] === true,
    },
    dropped: data['trades'].length - trades.length,
  };
}

export function parseJournal(raw: string | null) {
  if (!raw) return null;
  try {
    return readJournal(JSON.parse(raw));
  } catch {
    return null;
  }
}
