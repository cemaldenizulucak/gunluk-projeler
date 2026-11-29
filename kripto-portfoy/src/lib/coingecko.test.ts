import { describe, expect, it, vi } from 'vitest';
import { mockCoinGecko } from '../test/fixtures';
import { ApiError, fetchMarkets, fetchRates, searchCoins } from './coingecko';

describe('CoinGecko client', () => {
  it('requests markets for sorted ids in the chosen currency', async () => {
    const spy = mockCoinGecko();
    const data = await fetchMarkets(['ethereum', 'bitcoin'], 'eur');
    const url = new URL(String(spy.mock.calls[0]![0]));
    expect(url.searchParams.get('ids')).toBe('bitcoin,ethereum');
    expect(url.searchParams.get('vs_currency')).toBe('eur');
    expect(url.searchParams.get('sparkline')).toBe('true');
    expect(data.find((c) => c.id === 'bitcoin')!.current_price).toBe(90000);
  });
  it('does not call the API for an empty portfolio or a short query', async () => {
    const spy = mockCoinGecko();
    expect(await fetchMarkets([], 'usd')).toEqual([]);
    expect(await searchCoins('b')).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
  it('turns a 429 into a friendly rate-limit error', async () => {
    mockCoinGecko({ marketsStatus: 429 });
    await expect(fetchMarkets(['bitcoin'], 'usd')).rejects.toThrow(/rate limit/);
  });
  it('turns a network failure into an ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(fetchRates()).rejects.toBeInstanceOf(ApiError);
  });
  it('reads fiat rates', async () => {
    mockCoinGecko();
    expect(await fetchRates()).toEqual({ usd: 100000, eur: 90000, try: 4000000, gbp: 80000 });
  });
});
