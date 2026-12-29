import { createStore, useStore } from 'zustand';
import { createContext, use } from 'react';
import { loadMarket } from '../data/binance';
import { parseCsv } from '../data/csv';
import { PRESETS } from '../data/presets';
import { sampleCandles } from '../data/sample';
import type { Candles, Setup } from '../engine/types';
import { save, type Saved, type Source } from './schema';

export type Page = 'rules' | 'result' | 'tune';

export interface State {
  setup: Setup;
  past: Setup[];
  /** What the prices on screen are. While others load, or if loading fails, these stay. */
  source: Source;
  candles: Candles;
  fileName: string | null;
  loading: Source | null;
  problem: { text: string; retry: Source | null } | null;
  page: Page;

  edit(change: (draft: Setup) => void): void;
  replace(setup: Setup): void;
  undo(): void;
  open(source: Source): Promise<void>;
  openFile(file: File): Promise<void>;
  show(page: Page): void;
  dismiss(): void;
}

export function createAppStore(work: Saved | null, note: string | null = null) {
  let request: AbortController | null = null;

  const store = createStore<State>()((set, get) => ({
    setup: work?.setup ?? structuredClone(PRESETS[1]!.setup),
    past: [],
    source: { type: 'sample' },
    candles: sampleCandles(),
    fileName: null,
    loading: null,
    problem: note ? { text: note, retry: null } : null,
    page: 'result',

    edit(change) {
      const next = structuredClone(get().setup);
      change(next);
      get().replace(next);
    },
    replace(setup) {
      const { setup: old, past } = get();
      if (JSON.stringify(old) !== JSON.stringify(setup)) set({ setup, past: [...past.slice(-99), old] });
    },
    undo() {
      const { past } = get();
      if (past.length) set({ setup: past.at(-1)!, past: past.slice(0, -1) });
    },

    async open(source) {
      request?.abort();
      if (source.type !== 'market') {
        if (source.type === 'sample') set({ source, candles: sampleCandles(), fileName: null, loading: null, problem: null });
        return;
      }
      const mine = (request = new AbortController());
      set({ loading: source, problem: null });
      try {
        const candles = await loadMarket(source, mine.signal);
        if (!mine.signal.aborted) set({ source, candles, fileName: null, loading: null });
      } catch (error) {
        if (!mine.signal.aborted) set({ loading: null, problem: { text: (error as Error).message, retry: source } });
      }
    },
    async openFile(file) {
      request?.abort();
      set({ loading: null, problem: null });
      try {
        set({ candles: parseCsv(await file.text()), source: { type: 'csv' }, fileName: file.name });
      } catch (error) {
        set({ problem: { text: `${file.name} was not opened. ${(error as Error).message}`, retry: null } });
      }
    },
    show: (page) => set({ page }),
    dismiss: () => set({ problem: null }),
  }));

  if (work?.source.type === 'market') void store.getState().open(work.source);
  if (work?.source.type === 'csv') {
    store.setState({ problem: { text: 'This strategy was tested on a CSV file. Files are not stored, so open yours again. The sample prices are shown until then.', retry: null } });
  }
  store.subscribe((state, before) => {
    if (state.setup !== before.setup || state.source !== before.source) save({ setup: state.setup, source: state.loading ?? state.source });
  });
  return store;
}

export type AppStore = ReturnType<typeof createAppStore>;
export const StoreContext = createContext<AppStore | null>(null);
export function useApp<T>(pick: (state: State) => T): T {
  return useStore(use(StoreContext)!, pick);
}
