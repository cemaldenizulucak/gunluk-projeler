import { useQuery } from '@tanstack/react-query';
import { fetchTopCoins, loadSnapshot, saveSnapshot } from '../lib/coingecko';
import type { Currency } from '../lib/types';

export const REFRESH_MS = 60_000;

export function useMarkets(currency: Currency) {
  return useQuery({
    queryKey: ['markets', currency],
    queryFn: async ({ signal }) => {
      const coins = await fetchTopCoins(currency, signal);
      saveSnapshot(currency, coins);
      return coins;
    },
    // Start from the last saved answer (if any) so the map appears instantly, then refresh in the background.
    initialData: () => loadSnapshot(currency)?.coins,
    initialDataUpdatedAt: () => loadSnapshot(currency)?.savedAt,
    staleTime: 30_000,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  });
}
