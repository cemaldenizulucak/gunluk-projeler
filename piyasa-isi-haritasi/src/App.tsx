import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heatmap } from './components/Heatmap';
import { Segmented } from './components/Segmented';
import { Legend } from './components/Legend';
import { SummaryBar } from './components/SummaryBar';
import { CoinPanel } from './components/CoinPanel';
import { useSettings } from './hooks/useSettings';
import { useMarkets } from './hooks/useMarkets';
import { useElementSize } from './hooks/useElementSize';
import { useNow } from './hooks/useNow';
import { useTheme } from './hooks/useTheme';
import { layoutTiles, matchesQuery, selectCoins, summarize } from './lib/market';
import { formatAgo } from './lib/format';
import type { Currency, Period, Settings, SizeMetric } from './lib/types';

export default function App() {
  const { settings, update } = useSettings();
  const theme = useTheme(settings.theme);
  const { data, error, isPending, isError, isFetching, dataUpdatedAt, refetch } = useMarkets(settings.currency);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapRef, size] = useElementSize<HTMLDivElement>();
  const searchRef = useRef<HTMLInputElement>(null);
  const now = useNow();

  const coins = useMemo(() => selectCoins(data ?? [], settings), [data, settings]);
  const tiles = useMemo(() => layoutTiles(coins, settings.metric, size.width, size.height), [coins, settings.metric, size]);
  const summary = useMemo(() => summarize(coins, settings.period), [coins, settings.period]);
  const matches = useMemo(() => (query.trim() ? coins.filter((c) => matchesQuery(c, query)) : coins), [coins, query]);
  const selected = coins.find((c) => c.id === selectedId) ?? null;
  const closePanel = useCallback(() => setSelectedId(null), []);

  // "/" focuses search, like many dashboards.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(t.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => update(k, v);

  return (
    <div className="mx-auto flex min-h-screen max-w-[1500px] flex-col gap-3 p-3 sm:p-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Heat<span className="text-green-600 dark:text-green-400">field</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Top crypto markets at a glance · data from CoinGecko</p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
          {isFetching ? 'Updating…' : dataUpdatedAt ? `Updated ${formatAgo(now - dataUpdatedAt)}` : ''}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none disabled:opacity-50 dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800"
        >
          ↻ Refresh
        </button>
        <button
          type="button"
          onClick={() => update('theme', theme === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none dark:bg-slate-900 dark:ring-slate-700 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <Segmented<SizeMetric>
          label="Size"
          value={settings.metric}
          onChange={set('metric')}
          options={[
            { value: 'volume', label: 'Volume' },
            { value: 'marketCap', label: 'Market cap' },
          ]}
        />
        <Segmented<Period>
          label="Change"
          value={settings.period}
          onChange={set('period')}
          options={[
            { value: '1h', label: '1h' },
            { value: '24h', label: '24h' },
            { value: '7d', label: '7d' },
          ]}
        />
        <Segmented<Settings['limit']>
          label="Show"
          value={settings.limit}
          onChange={set('limit')}
          options={[
            { value: 25, label: '25' },
            { value: 50, label: '50' },
            { value: 100, label: '100' },
          ]}
        />
        <Segmented<Currency>
          label="Currency"
          value={settings.currency}
          onChange={set('currency')}
          options={[
            { value: 'usd', label: 'USD' },
            { value: 'eur', label: 'EUR' },
            { value: 'try', label: 'TRY' },
          ]}
        />
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={settings.hideStable} onChange={(e) => update('hideStable', e.target.checked)} className="h-4 w-4 accent-green-600" />
          Hide stablecoins
        </label>
        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="search" className="sr-only">
            Find a coin
          </label>
          <input
            id="search"
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Find a coin  ( / )"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches[0]) setSelectedId(matches[0].id);
              if (e.key === 'Escape') setQuery('');
            }}
            className="w-44 rounded-lg bg-slate-100 px-3 py-1.5 text-sm outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-amber-400 dark:bg-slate-800"
          />
        </div>
      </div>

      {isError && data && (
        <div role="status" className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
          Could not refresh: {error.message} Showing data from {formatAgo(now - dataUpdatedAt)}.
        </div>
      )}

      {coins.length > 0 && <SummaryBar summary={summary} period={settings.period} currency={settings.currency} onSelect={setSelectedId} />}

      <div className="flex flex-1 flex-col gap-3 lg:flex-row">
        <main className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Legend period={settings.period} />
            <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              {query.trim()
                ? matches.length
                  ? `${matches.length} match${matches.length === 1 ? '' : 'es'} · Enter to open`
                  : `No coin matches “${query.trim()}”`
                : 'Click a tile or use the arrow keys'}
            </p>
          </div>
          <div ref={mapRef} className="relative h-[60vh] min-h-[380px] rounded-xl bg-slate-900 lg:h-[calc(100vh-290px)]">
            {isPending ? (
              <div aria-busy="true" className="flex h-full animate-pulse items-center justify-center rounded-xl bg-slate-800 text-sm text-slate-300">
                Loading market data…
              </div>
            ) : isError && !data ? (
              <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-200">
                <p className="font-semibold">Market data is not available right now.</p>
                <p className="text-sm text-slate-400">{error.message}</p>
                <button type="button" onClick={() => void refetch()} className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-200">
                  Try again
                </button>
              </div>
            ) : tiles.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-300">No coins to show.</div>
            ) : (
              <Heatmap
                tiles={tiles}
                period={settings.period}
                metric={settings.metric}
                currency={settings.currency}
                query={query}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            )}
          </div>
        </main>
        {selected && (
          <div className="lg:w-80">
            <CoinPanel coin={selected} currency={settings.currency} onClose={closePanel} />
          </div>
        )}
      </div>

      <footer className="pt-2 text-center text-xs text-slate-500 dark:text-slate-400">
        Prices refresh every minute · Not financial advice · Built with React, TypeScript and D3
      </footer>
    </div>
  );
}
