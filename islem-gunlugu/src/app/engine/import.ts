import {
  detectDateOrder,
  detectDecimal,
  parseDate,
  parseNumber,
  unsafeText,
  type DateOrder,
  type Decimal,
  type Table,
} from './csv';
import { tradesFromFills, type Fill } from './fills';
import { cleanTags, problems, stopIsValid, type Trade, type TradeDraft } from './trade';

/** One row per finished trade, or one row per order that was filled. */
export type RowKind = 'trades' | 'fills';

export interface FieldSpec {
  id: string;
  label: string;
  required: boolean;
  names: string[];
}

const COMMON = {
  symbol: ['symbol', 'ticker', 'instrument', 'market', 'pair', 'asset', 'item', 'contract'],
  side: ['side', 'direction', 'type', 'buysell', 'action', 'position', 'positionside'],
  qty: [
    'quantity',
    'qty',
    'size',
    'amount',
    'volume',
    'shares',
    'contracts',
    'lots',
    'filled',
    'units',
  ],
  fees: ['fees', 'fee', 'commission', 'commissions', 'cost', 'costs', 'tradingfee'],
  point: ['pointvalue', 'multiplier', 'contractsize', 'contractmultiplier'],
};

export const FIELDS: Record<RowKind, FieldSpec[]> = {
  trades: [
    { id: 'symbol', label: 'Symbol', required: true, names: COMMON.symbol },
    { id: 'side', label: 'Side', required: true, names: COMMON.side },
    { id: 'qty', label: 'Size', required: true, names: COMMON.qty },
    {
      id: 'entry',
      label: 'Entry price',
      required: true,
      names: [
        'entry',
        'entryprice',
        'openprice',
        'priceopen',
        'avgentry',
        'avgentryprice',
        'averageentry',
        'buyprice',
        'price',
      ],
    },
    {
      id: 'exit',
      label: 'Exit price',
      required: true,
      names: [
        'exit',
        'exitprice',
        'closeprice',
        'priceclose',
        'avgexit',
        'avgexitprice',
        'averageexit',
        'sellprice',
        'price2',
      ],
    },
    {
      id: 'openedAt',
      label: 'Entry time',
      required: true,
      names: [
        'opened',
        'openedat',
        'entrytime',
        'entrydate',
        'opentime',
        'opendate',
        'timeopen',
        'dateopen',
        'time',
        'date',
      ],
    },
    {
      id: 'closedAt',
      label: 'Exit time',
      required: true,
      names: [
        'closed',
        'closedat',
        'exittime',
        'exitdate',
        'closetime',
        'closedate',
        'timeclose',
        'dateclose',
        'time2',
        'date2',
      ],
    },
    {
      id: 'stop',
      label: 'Stop',
      required: false,
      names: ['stop', 'stoploss', 'sl', 'initialstop', 'stopprice'],
    },
    { id: 'fees', label: 'Fees', required: false, names: COMMON.fees },
    { id: 'pointValue', label: 'Point value', required: false, names: COMMON.point },
    {
      id: 'tags',
      label: 'Tags',
      required: false,
      names: ['tags', 'tag', 'setup', 'strategy', 'labels'],
    },
    { id: 'note', label: 'Note', required: false, names: ['note', 'notes', 'comment', 'comments'] },
  ],
  fills: [
    { id: 'symbol', label: 'Symbol', required: true, names: COMMON.symbol },
    { id: 'side', label: 'Buy or sell', required: true, names: COMMON.side },
    { id: 'qty', label: 'Size', required: true, names: COMMON.qty },
    {
      id: 'price',
      label: 'Fill price',
      required: true,
      names: [
        'price',
        'fillprice',
        'avgprice',
        'averageprice',
        'avgfillprice',
        'executionprice',
        'tradeprice',
        'tprice',
      ],
    },
    {
      id: 'at',
      label: 'Fill time',
      required: true,
      names: [
        'time',
        'date',
        'datetime',
        'filltime',
        'executiontime',
        'tradetime',
        'dateutc',
        'timeutc',
        'filledat',
        'tradedate',
        'timestamp',
      ],
    },
    { id: 'fees', label: 'Fee', required: false, names: COMMON.fees },
    { id: 'pointValue', label: 'Point value', required: false, names: COMMON.point },
  ],
};

/** Field id → column index. A field without a column is missing from the object. */
export type Mapping = Record<string, number>;

const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function guessMapping(headers: readonly string[], kind: RowKind): Mapping {
  const names = headers.map(normal);
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const exact of [true, false]) {
    for (const field of FIELDS[kind]) {
      if (field.id in mapping) continue;
      for (const name of field.names) {
        const at = names.findIndex(
          (h, i) =>
            !used.has(i) &&
            (exact ? h === name : name.length > 3 && !/\d$/.test(h) && h.startsWith(name)),
        );
        if (at < 0) continue;
        mapping[field.id] = at;
        used.add(at);
        break;
      }
    }
  }
  return mapping;
}

export const missingFields = (mapping: Mapping, kind: RowKind): FieldSpec[] =>
  FIELDS[kind].filter((f) => f.required && !(f.id in mapping));

export function guessKind(headers: readonly string[]): RowKind {
  const missing = (kind: RowKind) => missingFields(guessMapping(headers, kind), kind).length;
  return missing('trades') <= missing('fills') ? 'trades' : 'fills';
}

export interface Reading {
  decimal: Decimal;
  order: DateOrder;
}

const NUMERIC = ['qty', 'entry', 'exit', 'price', 'stop', 'fees', 'pointValue'];
const DATES = ['openedAt', 'closedAt', 'at'];

export function guessReading(table: Table, mapping: Mapping): Reading & { certain: boolean } {
  const column = (ids: string[]) =>
    ids.flatMap((id) => (id in mapping ? table.rows.map((r) => r.cells[mapping[id]] ?? '') : []));
  return { decimal: detectDecimal(column(NUMERIC)), ...detectDateOrder(column(DATES)) };
}

export interface Issue {
  line: number;
  message: string;
  /** True when the row could not be used at all. */
  skipped: boolean;
}

export interface ImportResult {
  drafts: TradeDraft[];
  issues: Issue[];
}

function readSide(text: string): 'buy' | 'sell' | null {
  const s = text.trim().toLowerCase();
  if (/^(b|buy|bot|bought|long|l)\b/.test(s)) return 'buy';
  if (/^(s|sell|sld|sold|short)\b/.test(s)) return 'sell';
  return null;
}

class RowError extends Error {}

export function readTrades(
  table: Table,
  kind: RowKind,
  mapping: Mapping,
  reading: Reading,
): ImportResult {
  const issues: Issue[] = [];
  const label = (id: string) => FIELDS[kind].find((f) => f.id === id)!.label.toLowerCase();

  const text = (cells: string[], id: string) =>
    id in mapping ? (cells[mapping[id]] ?? '').trim() : '';
  const optional = (cells: string[], id: string): number | null => {
    const raw = text(cells, id);
    if (!raw || /^(-|–|n\/?a)$/i.test(raw)) return null;
    const n = parseNumber(raw, reading.decimal);
    if (n === null) throw new RowError(`“${raw}” is not a number (${label(id)}).`);
    return n;
  };
  const number = (cells: string[], id: string): number => {
    const n = optional(cells, id);
    if (n === null) throw new RowError(`The ${label(id)} is empty.`);
    return n;
  };
  const date = (cells: string[], id: string): string => {
    const raw = text(cells, id);
    if (!raw) throw new RowError(`The ${label(id)} is empty.`);
    const at = parseDate(raw, reading.order);
    if (!at) throw new RowError(`“${raw}” is not a date (${label(id)}).`);
    return at;
  };
  const side = (cells: string[]) => {
    const raw = text(cells, 'side');
    const s = readSide(raw);
    if (!s) throw new RowError(`“${raw}” is not a side. Use buy, sell, long or short.`);
    return s;
  };
  // Brokers write a fee of 2 dollars as 2 or as -2. The column as a whole shows which.
  const fees = table.rows.map((r) => parseNumber(text(r.cells, 'fees'), reading.decimal) ?? 0);
  const feeSign = fees.filter((f) => f < 0).length > fees.filter((f) => f > 0).length ? -1 : 1;
  const fee = (cells: string[]) => (optional(cells, 'fees') ?? 0) * feeSign || 0;

  const eachRow = (read: (cells: string[], line: number) => void) => {
    for (const { line, cells } of table.rows) {
      try {
        read(cells, line);
      } catch (e) {
        if (!(e instanceof RowError)) throw e;
        issues.push({ line, message: e.message, skipped: true });
      }
    }
  };

  if (kind === 'fills') {
    const fills: Fill[] = [];
    eachRow((cells) => {
      const qty = Math.abs(number(cells, 'qty'));
      const price = number(cells, 'price');
      const symbol = unsafeText(text(cells, 'symbol')).toUpperCase();
      if (!symbol) throw new RowError('The symbol is empty.');
      if (qty === 0) throw new RowError('The size is 0.');
      if (price <= 0) throw new RowError('The fill price must be above 0.');
      const pointValue = optional(cells, 'pointValue') ?? 1;
      if (pointValue <= 0) throw new RowError('The point value must be above 0.');
      fills.push({
        symbol,
        action: side(cells),
        qty,
        price,
        fee: fee(cells),
        at: date(cells, 'at'),
        pointValue,
      });
    });
    return { drafts: tradesFromFills(newestLast(fills)), issues };
  }

  const drafts: TradeDraft[] = [];
  eachRow((cells, line) => {
    const direction = side(cells) === 'buy' ? 'long' : 'short';
    const entry = number(cells, 'entry');
    const exit = optional(cells, 'exit');
    let stop = optional(cells, 'stop');
    let ignoredStop = false;
    // Platforms export the last stop. Once trailed past the entry it says nothing about the first risk.
    if (stop !== null && (stop <= 0 || !stopIsValid(direction, entry, stop))) {
      ignoredStop = stop > 0;
      stop = null;
    }
    const draft: TradeDraft = {
      symbol: unsafeText(text(cells, 'symbol')).toUpperCase(),
      side: direction,
      qty: Math.abs(number(cells, 'qty')),
      entry,
      exit,
      stop,
      fees: fee(cells),
      pointValue: optional(cells, 'pointValue') ?? 1,
      openedAt: date(cells, 'openedAt'),
      closedAt: exit === null && !text(cells, 'closedAt') ? null : date(cells, 'closedAt'),
      tags: cleanTags(unsafeText(text(cells, 'tags')).split(/[;,|]/)),
      note: unsafeText(text(cells, 'note')),
    };
    const problem = Object.values(problems(draft))[0];
    if (problem) throw new RowError(problem);
    drafts.push(draft);
    if (ignoredStop) {
      issues.push({
        line,
        message:
          'The stop is on the profit side of the entry, so it was moved later. Imported without an R.',
        skipped: false,
      });
    }
  });
  return { drafts, issues };
}

/** Many exports list the newest order first. Orders in the same minute must keep their real order. */
function newestLast(fills: Fill[]): Fill[] {
  if (fills.length > 1 && fills[0].at > fills[fills.length - 1].at) return fills.reverse();
  return fills;
}

const openKey = (t: TradeDraft) => [t.symbol, t.side, t.openedAt, t.entry, t.qty].join('|');
const fullKey = (t: TradeDraft) => [openKey(t), t.exit, t.closedAt].join('|');

export interface Merge {
  added: TradeDraft[];
  /** Positions that were open in the journal and are closed in the file. */
  closing: { id: string; draft: TradeDraft }[];
  duplicates: number;
}

/**
 * Importing the same file twice must not double the results. Two equal rows inside one file are two
 * real trades though, so a row only counts as known as often as the journal already has it.
 */
export function mergeInto(existing: readonly Trade[], drafts: readonly TradeDraft[]): Merge {
  const known = new Map<string, number>();
  const open = new Map<string, string[]>();
  for (const t of existing) {
    known.set(fullKey(t), (known.get(fullKey(t)) ?? 0) + 1);
    if (t.closedAt === null) open.set(openKey(t), [...(open.get(openKey(t)) ?? []), t.id]);
  }
  const merge: Merge = { added: [], closing: [], duplicates: 0 };
  for (const draft of drafts) {
    const left = known.get(fullKey(draft)) ?? 0;
    if (left > 0) {
      known.set(fullKey(draft), left - 1);
      merge.duplicates++;
      continue;
    }
    const id = draft.closedAt === null ? undefined : open.get(openKey(draft))?.shift();
    if (id) merge.closing.push({ id, draft });
    else merge.added.push(draft);
  }
  return merge;
}
