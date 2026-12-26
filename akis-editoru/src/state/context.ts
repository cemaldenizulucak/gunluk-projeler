import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { FlowState, FlowStore } from './store';

const StoreContext = createContext<FlowStore | null>(null);
export const StoreProvider = StoreContext;

export function useFlowStore(): FlowStore {
  const store = use(StoreContext);
  if (!store) throw new Error('StoreProvider is missing');
  return store;
}

export const useFlow = <T,>(selector: (state: FlowState) => T): T => useStore(useFlowStore(), selector);
