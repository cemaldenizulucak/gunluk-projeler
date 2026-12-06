import { describe, expect, it, vi } from 'vitest';
import { ApiError, fetchTopCoins, loadSnapshot, marketsUrl, saveSnapshot } from './coingecko';
import { COINS } from '../test/fixtures';

describe('marketsUrl', () => {
  it('asks for the top 100 with 1h, 24h and 7d changes', () => {
    const u = new URL(marketsUrl('eur'));
    expect(u.pathname).toBe('/api/v3/coins/markets');
    expect(u.searchParams.get('vs_currency')).toBe('eur');
    expect(u.searchParams.get('per_page')).toBe('100');
    expect(u.searchParams.get('price_change_percentage')).toBe('1h,24h,7d');
  });
});

describe('fetchTopCoins', () => {
  it('returns valid coins and drops malformed rows', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([...COINS, { nope: true }]), { status: 200 }));
    expect(await fetchTopCoins('usd')).toHaveLength(COINS.length);
  });
  it('turns a 429 into a friendly rate-limit error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 429 }));
    await expect(fetchTopCoins('usd')).rejects.toMatchObject({ name: 'ApiError', status: 429 });
  });
  it('reports network failures', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(fetchTopCoins('usd')).rejects.toBeInstanceOf(ApiError);
  });
  it('rejects an unexpected body', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"error":"x"}', { status: 200 }));
    await expect(fetchTopCoins('usd')).rejects.toThrow('Unexpected');
  });
});

describe('snapshot cache', () => {
  it('saves and loads per currency', () => {
    saveSnapshot('usd', COINS, 1234);
    expect(loadSnapshot('usd')).toEqual({ currency: 'usd', savedAt: 1234, coins: COINS });
    expect(loadSnapshot('eur')).toBeUndefined();
  });
  it('ignores corrupt entries', () => {
    localStorage.setItem('heatfield:snapshot:usd', '{broken');
    expect(loadSnapshot('usd')).toBeUndefined();
  });
});
