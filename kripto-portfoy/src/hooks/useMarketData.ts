import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchMarkets, fetchRates, searchCoins } from '../lib/coingecko';
import type { Currency } from '../lib/types';

export const PRICE_REFRESH_MS = 60_000;

/** Live prices for the coins in the portfolio, refreshed every minute. */
export function useMarkets(ids: string[], currency: Currency) {
  const key = [...ids].sort();
  return useQuery({
    queryKey: ['markets', currency, key],
    queryFn: ({ signal }) => fetchMarkets(key, currency, signal),
    enabled: key.length > 0,
    refetchInterval: PRICE_REFRESH_MS,
    staleTime: 30_000,
    placeholderData: keepPreviousData, // keep showing old prices while a new currency loads
  });
}

/** Fiat exchange rates, so a buy entered in USD can be shown in EUR or TRY. */
export function useRates() {
  return useQuery({
    queryKey: ['rates'],
    queryFn: ({ signal }) => fetchRates(signal),
    staleTime: 10 * 60_000,
    refetchInterval: 10 * 60_000,
  });
}

export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useCoinSearch(query: string) {
  const q = useDebounced(query.trim().toLowerCase());
  return useQuery({
    queryKey: ['search', q],
    queryFn: ({ signal }) => searchCoins(q, signal),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
