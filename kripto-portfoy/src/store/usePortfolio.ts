import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addHolding, parseHoldings, removeHolding, updateHolding } from '../lib/portfolio';
import { CURRENCIES, type Currency, type Holding, type Rates } from '../lib/types';

export const STORAGE_KEY = 'crypto-portfolio:v1';

export const DEMO_HOLDINGS: Holding[] = [
  { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', amount: 0.15, buyPrice: 62000, buyCurrency: 'usd' },
  { coinId: 'ethereum', symbol: 'eth', name: 'Ethereum', amount: 2.4, buyPrice: 2900, buyCurrency: 'usd' },
  { coinId: 'solana', symbol: 'sol', name: 'Solana', amount: 30, buyPrice: 140, buyCurrency: 'usd' },
  { coinId: 'chainlink', symbol: 'link', name: 'Chainlink', amount: 120, buyPrice: 14, buyCurrency: 'usd' },
  { coinId: 'cardano', symbol: 'ada', name: 'Cardano', amount: 2500, buyPrice: 0.45, buyCurrency: 'usd' },
];

type Theme = 'light' | 'dark';

interface PortfolioState {
  holdings: Holding[];
  currency: Currency;
  theme: Theme | null;
  /** last removed holding, for undo */
  removed: { holding: Holding; index: number } | null;
  add: (h: Holding, rates?: Rates) => void;
  update: (coinId: string, patch: Partial<Pick<Holding, 'amount' | 'buyPrice' | 'buyCurrency'>>) => void;
  remove: (coinId: string) => void;
  undoRemove: () => void;
  replaceAll: (h: Holding[]) => void;
  setCurrency: (c: Currency) => void;
  setTheme: (t: Theme) => void;
}

export const usePortfolio = create<PortfolioState>()(
  persist(
    (set, get) => ({
      holdings: [],
      currency: 'usd',
      theme: null,
      removed: null,
      add: (h, rates) => set({ holdings: addHolding(get().holdings, h, rates) }),
      update: (coinId, patch) => set({ holdings: updateHolding(get().holdings, coinId, patch) }),
      remove: (coinId) => {
        const index = get().holdings.findIndex((h) => h.coinId === coinId);
        if (index === -1) return;
        set({ removed: { holding: get().holdings[index]!, index }, holdings: removeHolding(get().holdings, coinId) });
      },
      undoRemove: () => {
        const r = get().removed;
        if (!r) return;
        const next = [...get().holdings];
        next.splice(Math.min(r.index, next.length), 0, r.holding);
        set({ holdings: next, removed: null });
      },
      replaceAll: (holdings) => set({ holdings, removed: null }),
      setCurrency: (currency) => set({ currency }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: ({ holdings, currency, theme }) => ({ holdings, currency, theme }),
      // Never trust what is in localStorage: validate on the way in.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PortfolioState>;
        let holdings: Holding[] = [];
        try {
          holdings = parseHoldings(p.holdings ?? []);
        } catch {
          holdings = [];
        }
        return {
          ...current,
          holdings,
          currency: CURRENCIES.includes(p.currency as Currency) ? (p.currency as Currency) : current.currency,
          theme: p.theme === 'dark' || p.theme === 'light' ? p.theme : null,
        };
      },
    },
  ),
);
