import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { State, Store } from './store';

const StoreContext = createContext<Store | null>(null);
export const StoreProvider = StoreContext.Provider;

export function useLatchStore(): Store {
  const store = use(StoreContext);
  if (!store) throw new Error('StoreProvider is missing.');
  return store;
}

export const useLatch = <T>(select: (state: State) => T): T => useStore(useLatchStore(), select);
