import { describe, expect, it } from 'vitest';
import { changeOf, colorFor, isStablecoin, layoutTiles, matchesQuery, neighbor, selectCoins, sizeOf, summarize } from './market';
import { COINS } from '../test/fixtures';
import type { Tile } from './types';

const byId = (id: string) => COINS.find((c) => c.id === id)!;

describe('selectCoins', () => {
  it('hides stablecoins and limits the list in market-cap order', () => {
    const out = selectCoins([...COINS].reverse(), { limit: 3, hideStable: true });
    expect(out.map((c) => c.id)).toEqual(['bitcoin', 'ethereum', 'solana']);
  });
  it('keeps stablecoins when asked', () => {
    expect(selectCoins(COINS, { limit: 100, hideStable: false })).toHaveLength(6);
  });
  it('detects stablecoins by symbol', () => {
    expect(isStablecoin(byId('tether'))).toBe(true);
    expect(isStablecoin(byId('bitcoin'))).toBe(false);
  });
});

describe('changeOf / sizeOf', () => {
  it('reads the chosen period', () => {
    expect(changeOf(byId('solana'), '1h')).toBe(1.2);
    expect(changeOf(byId('solana'), '24h')).toBe(6.5);
    expect(changeOf(byId('solana'), '7d')).toBe(-4);
  });
  it('returns null for missing data and 0 size for missing values', () => {
    const c = { ...byId('bitcoin'), price_change_percentage_7d_in_currency: null, total_volume: null };
    expect(changeOf(c, '7d')).toBeNull();
    expect(sizeOf(c, 'volume')).toBe(0);
  });
});

describe('layoutTiles', () => {
  const area = (t: Tile) => (t.x1 - t.x0) * (t.y1 - t.y0);

  it('fills the box and keeps tiles inside it', () => {
    const tiles = layoutTiles(COINS, 'marketCap', 800, 500, 0);
    expect(tiles).toHaveLength(6);
    for (const t of tiles) {
      expect(t.x0).toBeGreaterThanOrEqual(0);
      expect(t.y0).toBeGreaterThanOrEqual(0);
      expect(t.x1).toBeLessThanOrEqual(800);
      expect(t.y1).toBeLessThanOrEqual(500);
    }
    const total = tiles.reduce((s, t) => s + area(t), 0);
    expect(total).toBeGreaterThan(800 * 500 * 0.98);
  });

  it('makes tile area follow the chosen metric', () => {
    const byCap = layoutTiles(COINS, 'marketCap', 800, 500, 0);
    const byVol = layoutTiles(COINS, 'volume', 800, 500, 0);
    const tileOf = (tiles: Tile[], id: string) => tiles.find((t) => t.coin.id === id)!;
    expect(area(tileOf(byCap, 'bitcoin'))).toBeGreaterThan(area(tileOf(byCap, 'tether')));
    expect(area(tileOf(byVol, 'tether'))).toBeGreaterThan(area(tileOf(byVol, 'bitcoin')));
    // BTC has ~2/3 of the total market cap in the fixture
    expect(area(tileOf(byCap, 'bitcoin')) / (800 * 500)).toBeCloseTo(2_000_000 / 2_800_000, 1);
  });

  it('skips coins with no size and handles an empty box', () => {
    const coins = [...COINS, { ...byId('cardano'), id: 'ghost', total_volume: 0 }];
    expect(layoutTiles(coins, 'volume', 400, 300).some((t) => t.coin.id === 'ghost')).toBe(false);
    expect(layoutTiles(COINS, 'volume', 0, 300)).toEqual([]);
    expect(layoutTiles([], 'volume', 400, 300)).toEqual([]);
  });
});

describe('colorFor', () => {
  it('uses red for losses, green for gains and clamps extremes', () => {
    const red = colorFor(-50, '24h');
    const green = colorFor(50, '24h');
    expect(red).toBe(colorFor(-8, '24h'));
    expect(green).toBe(colorFor(8, '24h'));
    const [r1, g1] = red.match(/\d+/g)!.map(Number);
    const [r2, g2] = green.match(/\d+/g)!.map(Number);
    expect(r1!).toBeGreaterThan(g1!);
    expect(g2!).toBeGreaterThan(r2!);
  });
  it('scales by period: +2% is full green for 1h but not for 7d', () => {
    expect(colorFor(2, '1h')).toBe(colorFor(10, '1h'));
    expect(colorFor(2, '7d')).not.toBe(colorFor(20, '7d'));
  });
  it('shows grey for missing data', () => {
    expect(colorFor(null, '24h')).toBe('#64748b');
  });
});

describe('summarize', () => {
  it('counts breadth, finds best/worst and weights by market cap', () => {
    const s = summarize(COINS, '24h');
    expect(s.up).toBe(3);
    expect(s.down).toBe(2);
    expect(s.flat).toBe(1);
    expect(s.best?.id).toBe('solana');
    expect(s.worst?.id).toBe('dogecoin');
    const expected = (2 * 2e6 - 3 * 5e5 + 0.01 * 1.5e5 + 6.5 * 1e5 - 7 * 3e4 + 1 * 2e4) / 2_800_000;
    expect(s.weightedChange).toBeCloseTo(expected, 6);
    expect(s.totalVolume).toBe(183_000);
  });
  it('handles an empty list', () => {
    const s = summarize([], '24h');
    expect(s.weightedChange).toBeNull();
    expect(s.best).toBeNull();
  });
});

describe('matchesQuery', () => {
  it('matches symbol prefix or name, case-insensitive', () => {
    expect(matchesQuery(byId('bitcoin'), 'BT')).toBe(true);
    expect(matchesQuery(byId('bitcoin'), 'coin')).toBe(true);
    expect(matchesQuery(byId('bitcoin'), 'eth')).toBe(false);
    expect(matchesQuery(byId('bitcoin'), '  ')).toBe(true);
  });
});

describe('neighbor (arrow-key navigation)', () => {
  const t = (id: string, x0: number, y0: number, x1: number, y1: number): Tile => ({ coin: { ...byId('bitcoin'), id }, x0, y0, x1, y1 });
  // ┌───────┬───┐
  // │   A   │ B │
  // │       ├───┤
  // │       │ C │
  // ├───┬───┴───┤
  // │ D │   E   │
  // └───┴───────┘
  const tiles = [t('A', 0, 0, 200, 200), t('B', 200, 0, 300, 100), t('C', 200, 100, 300, 200), t('D', 0, 200, 100, 300), t('E', 100, 200, 300, 300)];
  const ids = (i: number) => tiles[i]!.coin.id;

  it('moves to the tile straight ahead', () => {
    expect(ids(neighbor(tiles, 0, 'right'))).toBe('B');
    expect(ids(neighbor(tiles, 1, 'down'))).toBe('C');
    expect(ids(neighbor(tiles, 2, 'left'))).toBe('A');
    expect(ids(neighbor(tiles, 2, 'down'))).toBe('E');
    expect(ids(neighbor(tiles, 3, 'up'))).toBe('A');
  });
  it('stays put at the edge', () => {
    expect(neighbor(tiles, 0, 'up')).toBe(0);
    expect(neighbor(tiles, 4, 'right')).toBe(4);
  });
});

describe('neighbor on a real layout', () => {
  it('every tile can reach every other tile with arrow keys', () => {
    const tiles = layoutTiles(COINS, 'volume', 900, 500);
    const seen = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const i = queue.shift()!;
      for (const d of ['left', 'right', 'up', 'down'] as const) {
        const n = neighbor(tiles, i, d);
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    expect(seen.size).toBe(tiles.length);
  });
});
