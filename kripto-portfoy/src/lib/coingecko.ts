import type { Currency, MarketCoin, Rates, SearchCoin } from './types';

// Free, key-less public API. Free tier is rate limited (~30 calls/min), so the app polls once a minute.
export const API = 'https://api.coingecko.com/api/v3';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { signal, headers: { accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Network error: could not reach CoinGecko.');
  }
  if (res.status === 429) throw new ApiError('CoinGecko rate limit reached. Prices will refresh in a minute.', 429);
  if (!res.ok) throw new ApiError(`CoinGecko answered ${res.status}.`, res.status);
  return (await res.json()) as T;
}

export function fetchMarkets(ids: string[], currency: Currency, signal?: AbortSignal): Promise<MarketCoin[]> {
  if (ids.length === 0) return Promise.resolve([]);
  const q = new URLSearchParams({
    vs_currency: currency,
    ids: [...ids].sort().join(','),
    sparkline: 'true',
    price_change_percentage: '24h',
    per_page: '250',
  });
  return getJson<MarketCoin[]>(`/coins/markets?${q}`, signal);
}

export async function searchCoins(query: string, signal?: AbortSignal): Promise<SearchCoin[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await getJson<{ coins: SearchCoin[] }>(`/search?query=${encodeURIComponent(q)}`, signal);
  return data.coins.slice(0, 8);
}

export async function fetchRates(signal?: AbortSignal): Promise<Rates> {
  const data = await getJson<{ rates: Record<string, { value: number }> }>('/exchange_rates', signal);
  const out: Rates = {};
  for (const c of ['usd', 'eur', 'try', 'gbp'] as const) {
    const v = data.rates[c]?.value;
    if (v) out[c] = v;
  }
  return out;
}
