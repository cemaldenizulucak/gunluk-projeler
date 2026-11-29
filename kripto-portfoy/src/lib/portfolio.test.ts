import { describe, expect, it } from 'vitest';
import { MARKETS } from '../test/fixtures';
import { addHolding, buildRows, convert, parseAmount, parseHoldings, portfolioHistory, removeHolding, sortRows, totals, updateHolding } from './portfolio';
import type { Holding } from './types';

const rates = { usd: 100000, eur: 90000, try: 4000000 };
const btc: Holding = { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', amount: 1, buyPrice: 50000, buyCurrency: 'usd' };
const eth: Holding = { coinId: 'ethereum', symbol: 'eth', name: 'Ethereum', amount: 10, buyPrice: 5000, buyCurrency: 'usd' };
const markets = [MARKETS.bitcoin!, MARKETS.ethereum!];

describe('convert', () => {
  it('converts through BTC-based rates', () => {
    expect(convert(100, 'usd', 'eur', rates)).toBeCloseTo(90);
    expect(convert(40, 'try', 'usd', rates)).toBeCloseTo(1);
  });
  it('returns the same amount for the same currency, null when a rate is missing', () => {
    expect(convert(5, 'gbp', 'gbp', undefined)).toBe(5);
    expect(convert(5, 'usd', 'gbp', rates)).toBeNull();
  });
});

describe('holdings list', () => {
  it('adds a new coin', () => {
    expect(addHolding([btc], eth)).toEqual([btc, eth]);
  });
  it('merges a second buy with a weighted average price', () => {
    const [h] = addHolding([btc], { ...btc, amount: 1, buyPrice: 70000 });
    expect(h!.amount).toBe(2);
    expect(h!.buyPrice).toBe(60000);
  });
  it('converts the second buy into the currency of the first lot before averaging', () => {
    const [h] = addHolding([btc], { ...btc, amount: 1, buyPrice: 63000, buyCurrency: 'eur' }, rates);
    expect(h!.buyPrice).toBeCloseTo((50000 + 70000) / 2);
  });
  it('updates and removes immutably', () => {
    const list = [btc, eth];
    const next = updateHolding(list, 'bitcoin', { amount: 3 });
    expect(next[0]!.amount).toBe(3);
    expect(list[0]!.amount).toBe(1);
    expect(removeHolding(list, 'bitcoin')).toEqual([eth]);
  });
});

describe('buildRows & totals', () => {
  it('computes value, P/L and share per coin', () => {
    const rows = buildRows([btc, eth], markets, 'usd', rates);
    const [b, e] = rows;
    expect(b!.value).toBe(100000);
    expect(b!.pnl).toBe(50000);
    expect(b!.pnlPct).toBe(100);
    expect(e!.value).toBe(40000);
    expect(e!.pnl).toBe(-10000);
    expect(b!.share + e!.share).toBeCloseTo(1);
    expect(b!.image).toBe('https://img.test/btc.png');
  });
  it('shows cost in the display currency', () => {
    const [b] = buildRows([btc], [{ ...MARKETS.bitcoin!, current_price: 90000 }], 'eur', rates);
    expect(b!.cost).toBeCloseTo(45000);
    expect(b!.pnl).toBeCloseTo(45000);
  });
  it('keeps a coin without a price but leaves it out of the totals', () => {
    const rows = buildRows([btc, { ...eth, coinId: 'unknown-coin' }], markets, 'usd', rates);
    expect(rows[1]!.value).toBeNull();
    const t = totals(rows);
    expect(t.value).toBe(100000);
    expect(t.pricedCount).toBe(1);
  });
  it('sums totals and the 24h change', () => {
    const t = totals(buildRows([btc, eth], markets, 'usd', rates));
    expect(t.value).toBe(140000);
    expect(t.cost).toBe(100000);
    expect(t.pnl).toBe(40000);
    expect(t.pnlPct).toBe(40);
    const before = 100000 / 1.02 + 40000 / 0.99;
    expect(t.change24h).toBeCloseTo(140000 - before);
  });
  it('returns null percentages for an empty portfolio', () => {
    const t = totals([]);
    expect(t.value).toBe(0);
    expect(t.pnlPct).toBeNull();
    expect(t.change24hPct).toBeNull();
  });
});

describe('portfolioHistory', () => {
  it('sums sparklines aligned from the newest point', () => {
    const rows = buildRows([btc, eth], markets, 'usd', rates);
    rows[1]!.sparkline = rows[1]!.sparkline.slice(3); // a shorter series
    const h = portfolioHistory(rows, 1_000_000_000_000);
    expect(h).toHaveLength(166);
    expect(h.at(-1)!.value).toBeCloseTo(140000);
    expect(h.at(-1)!.t).toBe(1_000_000_000_000);
    expect(h[0]!.t).toBe(1_000_000_000_000 - 7 * 24 * 3600 * 1000);
  });
  it('is empty without sparklines', () => {
    expect(portfolioHistory(buildRows([btc], [], 'usd', rates))).toEqual([]);
  });
});

describe('sortRows', () => {
  const rows = buildRows([btc, eth, { ...eth, coinId: 'nope', name: 'Aaa' }], markets, 'usd', rates);
  it('sorts by value and puts unknown values last', () => {
    expect(sortRows(rows, 'value', 'desc').map((r) => r.holding.coinId)).toEqual(['bitcoin', 'ethereum', 'nope']);
    expect(sortRows(rows, 'value', 'asc').map((r) => r.holding.coinId)).toEqual(['ethereum', 'bitcoin', 'nope']);
  });
  it('sorts by name', () => {
    expect(sortRows(rows, 'name', 'asc').map((r) => r.holding.name)).toEqual(['Aaa', 'Bitcoin', 'Ethereum']);
  });
});

describe('parseHoldings (untrusted input)', () => {
  it('accepts an export file and drops invalid or duplicate rows', () => {
    const list = parseHoldings({
      holdings: [
        btc,
        { ...btc, amount: 5 }, // duplicate
        { coinId: 'bad id!', amount: 1, buyPrice: 1 },
        { coinId: 'eth', amount: -1, buyPrice: 1 },
        { coinId: 'Solana', amount: '2', buyPrice: '10', buyCurrency: 'xyz', image: 'javascript:alert(1)' },
        null,
      ],
    });
    expect(list.map((h) => h.coinId)).toEqual(['bitcoin', 'solana']);
    expect(list[1]).toMatchObject({ amount: 2, buyPrice: 10, buyCurrency: 'usd', image: undefined });
  });
  it('throws when there is no list', () => {
    expect(() => parseHoldings({ foo: 1 })).toThrow(/holdings/);
  });
});

describe('parseAmount', () => {
  it.each([
    ['1.5', 1.5],
    ['1,5', 1.5],
    ['1 234.56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['.25', 0.25],
    ['', null],
    ['abc', null],
    ['1.2.3', null],
  ])('%s → %s', (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });
});
