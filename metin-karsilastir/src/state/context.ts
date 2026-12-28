import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { AppStore, State } from './store';

export const StoreContext = createContext<AppStore | null>(null);

export function useAppStore() {
  const store = use(StoreContext);
  if (!store) throw new Error('StoreContext is missing');
  return store;
}

export const useApp = <T,>(select: (state: State) => T) => useStore(useAppStore(), select);
