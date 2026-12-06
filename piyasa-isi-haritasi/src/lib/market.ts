import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
import { scaleLinear } from 'd3-scale';
import { interpolateLab } from 'd3-interpolate';
import type { Coin, Period, SizeMetric, Tile } from './types';

/** Coins pegged to a fiat currency. They hide the real market moves, so they can be filtered out. */
export const STABLECOINS = new Set([
  'usdt', 'usdc', 'dai', 'fdusd', 'tusd', 'usde', 'usds', 'pyusd', 'usdd', 'busd', 'frax', 'usd0', 'rlusd',
  'usdtb', 'usd1', 'eurc', 'gusd', 'lusd', 'susds', 'susde', 'usdp', 'usdy', 'usdx', 'eurt', 'bfusd', 'usdg', 'usdf',
]);

export function isStablecoin(coin: Coin): boolean {
  return STABLECOINS.has(coin.symbol.toLowerCase());
}

export function changeOf(coin: Coin, period: Period): number | null {
  const v =
    period === '1h'
      ? coin.price_change_percentage_1h_in_currency
      : period === '24h'
        ? coin.price_change_percentage_24h_in_currency
        : coin.price_change_percentage_7d_in_currency;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function sizeOf(coin: Coin, metric: SizeMetric): number {
  const v = metric === 'volume' ? coin.total_volume : coin.market_cap;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

export interface FilterOptions {
  limit: number;
  hideStable: boolean;
}

/** Ranks by market cap, drops stablecoins if asked, then keeps the first `limit`. */
export function selectCoins(coins: Coin[], { limit, hideStable }: FilterOptions): Coin[] {
  return [...coins]
    .sort((a, b) => (a.market_cap_rank ?? Infinity) - (b.market_cap_rank ?? Infinity))
    .filter((c) => !(hideStable && isStablecoin(c)))
    .slice(0, limit);
}

/** Squarified treemap: tile area is proportional to volume or market cap. Coins with no size are left out. */
export function layoutTiles(coins: Coin[], metric: SizeMetric, width: number, height: number, gap = 2): Tile[] {
  const sized = coins.filter((c) => sizeOf(c, metric) > 0);
  if (sized.length === 0 || width <= 0 || height <= 0) return [];
  type Node = { coin?: Coin; children?: Node[] };
  const root = hierarchy<Node>({ children: sized.map((coin) => ({ coin })) })
    .sum((d) => (d.coin ? sizeOf(d.coin, metric) : 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  treemap<Node>().tile(treemapSquarify.ratio(1.2)).size([width, height]).paddingInner(gap).round(true)(root);
  return root.leaves().map((leaf) => {
    const r = leaf as typeof leaf & { x0: number; y0: number; x1: number; y1: number };
    return { coin: leaf.data.coin!, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
  });
}

/** Changes beyond this many percent get the strongest colour; 1h moves are small, 7d moves are big. */
export const COLOR_RANGE: Record<Period, number> = { '1h': 2, '24h': 8, '7d': 20 };

const RED = '#c62828';
const GREEN = '#15803d';
const NEUTRAL = '#475569';

export function colorFor(change: number | null, period: Period): string {
  if (change === null) return '#64748b';
  const m = COLOR_RANGE[period];
  const scale = scaleLinear<string>().domain([-m, 0, m]).range([RED, NEUTRAL, GREEN]).interpolate(interpolateLab).clamp(true);
  return scale(change);
}

export interface Summary {
  count: number;
  up: number;
  down: number;
  flat: number;
  /** Average change weighted by market cap: a rough "whole market" move. */
  weightedChange: number | null;
  best: Coin | null;
  worst: Coin | null;
  totalVolume: number;
  totalMarketCap: number;
}

export function summarize(coins: Coin[], period: Period): Summary {
  let up = 0, down = 0, flat = 0, wSum = 0, w = 0, totalVolume = 0, totalMarketCap = 0;
  let best: Coin | null = null;
  let worst: Coin | null = null;
  for (const c of coins) {
    const ch = changeOf(c, period);
    const cap = sizeOf(c, 'marketCap');
    totalVolume += sizeOf(c, 'volume');
    totalMarketCap += cap;
    if (ch === null) continue;
    if (Math.abs(ch) < 0.05) flat++;
    else if (ch > 0) up++;
    else down++;
    if (cap > 0) {
      wSum += ch * cap;
      w += cap;
    }
    if (!best || ch > (changeOf(best, period) ?? -Infinity)) best = c;
    if (!worst || ch < (changeOf(worst, period) ?? Infinity)) worst = c;
  }
  return { count: coins.length, up, down, flat, weightedChange: w > 0 ? wSum / w : null, best, worst, totalVolume, totalMarketCap };
}

export function matchesQuery(coin: Coin, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return coin.symbol.toLowerCase().startsWith(q) || coin.name.toLowerCase().includes(q);
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * Keyboard navigation on a treemap: tiles are not in a grid, so pick the nearest tile that lies fully
 * beyond the current tile's edge in the pressed direction, preferring tiles straight ahead over diagonal ones.
 */
export function neighbor(tiles: Tile[], from: number, dir: Direction, gap = 2): number {
  const a = tiles[from];
  if (!a) return from;
  const ax = (a.x0 + a.x1) / 2;
  const ay = (a.y0 + a.y1) / 2;
  const horizontal = dir === 'left' || dir === 'right';
  let bestIdx = from;
  let bestScore = Infinity;
  tiles.forEach((t, i) => {
    if (i === from) return;
    // Distance from our edge to the candidate's near edge; negative = not in that direction.
    const ahead = dir === 'left' ? a.x0 - t.x1 : dir === 'right' ? t.x0 - a.x1 : dir === 'up' ? a.y0 - t.y1 : t.y0 - a.y1;
    if (ahead < -gap / 2) return;
    const overlaps = horizontal ? t.y0 < a.y1 && t.y1 > a.y0 : t.x0 < a.x1 && t.x1 > a.x0;
    const side = horizontal ? Math.abs((t.y0 + t.y1) / 2 - ay) : Math.abs((t.x0 + t.x1) / 2 - ax);
    const score = Math.max(0, ahead) + (overlaps ? side * 0.01 : side * 2 + 1000);
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  });
  return bestIdx;
}
