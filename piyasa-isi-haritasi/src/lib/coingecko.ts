import type { Coin, Currency, Snapshot } from './types';

// Free, key-less public API. The free tier is rate limited, so the app refreshes once a minute.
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

export function marketsUrl(currency: Currency): string {
  const q = new URLSearchParams({
    vs_currency: currency,
    order: 'market_cap_desc',
    per_page: '100',
    page: '1',
    sparkline: 'false',
    price_change_percentage: '1h,24h,7d',
  });
  return `${API}/coins/markets?${q}`;
}

export async function fetchTopCoins(currency: Currency, signal?: AbortSignal): Promise<Coin[]> {
  let res: Response;
  try {
    res = await fetch(marketsUrl(currency), { signal, headers: { accept: 'application/json' } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Network error: could not reach CoinGecko.');
  }
  if (res.status === 429) throw new ApiError('CoinGecko rate limit reached. Trying again in a minute.', 429);
  if (!res.ok) throw new ApiError(`CoinGecko answered ${res.status}.`, res.status);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new ApiError('Unexpected answer from CoinGecko.');
  return data.filter(isCoin);
}

function isCoin(x: unknown): x is Coin {
  if (typeof x !== 'object' || x === null) return false;
  const c = x as Record<string, unknown>;
  return typeof c.id === 'string' && typeof c.symbol === 'string' && typeof c.name === 'string';
}

/* Last good answer is kept in localStorage so the map still shows something offline or when rate limited. */
const key = (currency: Currency) => `heatfield:snapshot:${currency}`;

export function saveSnapshot(currency: Currency, coins: Coin[], now = Date.now()): void {
  try {
    const snap: Snapshot = { currency, savedAt: now, coins };
    localStorage.setItem(key(currency), JSON.stringify(snap));
  } catch {
    /* storage full or blocked: caching is optional */
  }
}

export function loadSnapshot(currency: Currency): Snapshot | undefined {
  try {
    const raw = localStorage.getItem(key(currency));
    if (!raw) return undefined;
    const snap = JSON.parse(raw) as Snapshot;
    if (snap.currency !== currency || !Array.isArray(snap.coins) || typeof snap.savedAt !== 'number') return undefined;
    return { ...snap, coins: snap.coins.filter(isCoin) };
  } catch {
    return undefined;
  }
}
