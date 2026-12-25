import { summarize } from './stats';
import { weekday, type ClosedTrade } from './trade';

/**
 * `atEntry` says whether the trader knew it when opening the trade. How long a trade was held is only
 * known afterwards: losers hit their stop fast, so "skip the short ones" would be skipping losers by
 * their result. Such a dimension can be looked at, but not used as a rule.
 */
export const DIMENSIONS = [
  { id: 'tag', label: 'Tag', atEntry: true },
  { id: 'symbol', label: 'Symbol', atEntry: true },
  { id: 'side', label: 'Side', atEntry: true },
  { id: 'weekday', label: 'Weekday', atEntry: true },
  { id: 'hour', label: 'Time of day', atEntry: true },
  { id: 'hold', label: 'Time held', atEntry: false },
] as const;

export type Dimension = (typeof DIMENSIONS)[number]['id'];

export interface Group {
  /** `dimension:key`, also used to leave the group out. */
  id: string;
  dimension: Dimension;
  label: string;
  count: number;
  net: number;
  winRate: number;
  averageR: number | null;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOLDS: [limit: number, label: string][] = [
  [15, 'Under 15 minutes'],
  [60, '15 to 60 minutes'],
  [240, '1 to 4 hours'],
  [1440, '4 to 24 hours'],
  [Infinity, 'A day or longer'],
];
const HOURS_PER_BLOCK = 3;
const two = (n: number) => String(n).padStart(2, '0');

/** The groups a trade belongs to. Only tags can give more than one. */
export function keysOf(c: ClosedTrade, dimension: Dimension): string[] {
  switch (dimension) {
    case 'tag':
      return c.trade.tags.length ? c.trade.tags : [''];
    case 'symbol':
      return [c.trade.symbol];
    case 'side':
      return [c.trade.side];
    case 'weekday':
      return [String(weekday(c.trade.openedAt))];
    case 'hour':
      return [String(Math.floor(Number(c.trade.openedAt.slice(11, 13)) / HOURS_PER_BLOCK))];
    case 'hold':
      return [String(HOLDS.findIndex(([limit]) => c.minutes < limit))];
  }
}

function labelOf(dimension: Dimension, key: string): string {
  switch (dimension) {
    case 'tag':
      return key || 'No tag';
    case 'symbol':
      return key;
    case 'side':
      return key === 'long' ? 'Long' : 'Short';
    case 'weekday':
      return WEEKDAYS[Number(key)];
    case 'hour': {
      const from = Number(key) * HOURS_PER_BLOCK;
      return `${two(from)}:00 to ${two(from + HOURS_PER_BLOCK)}:00`;
    }
    case 'hold':
      return HOLDS[Number(key)][1];
  }
}

/** Splits an id like `tag:late entry` or `tag:a:b` at the first colon only. */
function parseId(id: string): { dimension: Dimension; key: string } {
  const at = id.indexOf(':');
  return { dimension: id.slice(0, at) as Dimension, key: id.slice(at + 1) };
}

export function groupLabel(id: string): string {
  const { dimension, key } = parseId(id);
  return labelOf(dimension, key);
}

export function breakdown(closed: readonly ClosedTrade[], dimension: Dimension): Group[] {
  const groups = new Map<string, ClosedTrade[]>();
  for (const c of closed) {
    for (const key of keysOf(c, dimension)) {
      const list = groups.get(key);
      if (list) list.push(c);
      else groups.set(key, [c]);
    }
  }
  const rows = [...groups].map(([key, list]) => {
    const s = summarize(list);
    return {
      key,
      group: {
        id: `${dimension}:${key}`,
        dimension,
        label: labelOf(dimension, key),
        count: s.count,
        net: s.net,
        winRate: s.winRate ?? 0,
        averageR: s.averageR,
      } satisfies Group,
    };
  });
  const inTime = dimension === 'weekday' || dimension === 'hour' || dimension === 'hold';
  rows.sort((a, b) =>
    inTime
      ? Number(a.key) - Number(b.key)
      : b.group.net - a.group.net || a.key.localeCompare(b.key),
  );
  return rows.map((r) => r.group);
}

/** The trades that stay when every trade in any of the given groups is left out. */
export function without(closed: readonly ClosedTrade[], ids: ReadonlySet<string>): ClosedTrade[] {
  if (!ids.size) return [...closed];
  const rules = [...ids].map(parseId);
  return closed.filter((c) => !rules.some((r) => keysOf(c, r.dimension).includes(r.key)));
}

export const LEAK_MIN_TRADES = 8;

/** The groups that lost the most money, over all rules a trader could follow. */
export function biggestLeaks(closed: readonly ClosedTrade[], limit = 3): Group[] {
  return DIMENSIONS.filter((d) => d.atEntry)
    .flatMap((d) => breakdown(closed, d.id))
    .filter((g) => g.count >= LEAK_MIN_TRADES && g.count < closed.length && g.net < 0)
    .sort((a, b) => a.net - b.net)
    .slice(0, limit);
}
