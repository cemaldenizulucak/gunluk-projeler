import { lazy, Suspense, useRef, useState, type ChangeEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { HoldingDialog } from './components/HoldingDialog';
import { HoldingsTable } from './components/HoldingsTable';
import { SummaryCards } from './components/SummaryCards';
import { Toast } from './components/Toast';
import { useMarkets, useRates } from './hooks/useMarketData';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { buildRows, parseHoldings, portfolioHistory, totals } from './lib/portfolio';
import { CURRENCIES, type Currency, type Holding } from './lib/types';
import { DEMO_HOLDINGS, usePortfolio } from './store/usePortfolio';

// Recharts is the heaviest dependency: load the charts in their own chunk so the numbers show first.
const HistoryChart = lazy(() => import('./components/HistoryChart').then((m) => ({ default: m.HistoryChart })));
const AllocationChart = lazy(() => import('./components/AllocationChart').then((m) => ({ default: m.AllocationChart })));
const chartFallback = <div className="h-64 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />;

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const btn =
  'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800';

export default function App() {
  const { holdings, currency, add, update, remove, undoRemove, replaceAll, setCurrency } = usePortfolio();
  const { theme, toggle } = useTheme();
  const { toast, show, dismiss } = useToast();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; editing: Holding | null }>({ open: false, editing: null });
  const fileRef = useRef<HTMLInputElement>(null);

  const ids = holdings.map((h) => h.coinId);
  const markets = useMarkets(ids, currency);
  const rates = useRates();
  const rows = buildRows(holdings, markets.data, currency, rates.data);
  const sum = totals(rows);
  const history = portfolioHistory(rows, markets.dataUpdatedAt || Date.now());
  const firstLoad = markets.isPending && holdings.length > 0;

  function save(h: Holding) {
    if (dialog.editing) {
      update(h.coinId, { amount: h.amount, buyPrice: h.buyPrice, buyCurrency: h.buyCurrency });
      show(`${h.name} updated`);
    } else {
      const owned = holdings.some((x) => x.coinId === h.coinId);
      add(h, rates.data);
      show(owned ? `Merged into your ${h.name} position` : `${h.name} added`);
    }
    setDialog({ open: false, editing: null });
  }

  function removeCoin(coinId: string) {
    const h = holdings.find((x) => x.coinId === coinId);
    remove(coinId);
    if (h) show(`${h.name} removed`, { label: 'Undo', run: undoRemove });
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify({ app: 'crypto-portfolio', version: 1, holdings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `portfolio-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const list = parseHoldings(JSON.parse(await file.text()));
      if (list.length === 0) throw new Error('No valid holdings in this file.');
      const before = holdings;
      replaceAll(list);
      show(`Imported ${list.length} holdings`, { label: 'Undo', run: () => replaceAll(before) });
    } catch (err) {
      show(err instanceof SyntaxError ? 'That file is not valid JSON.' : (err as Error).message);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex items-center gap-3">
          <span aria-hidden className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500 text-xl font-black text-slate-950">₵</span>
          <div>
            <h1 className="text-xl font-bold leading-tight">Crypto Portfolio</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {markets.dataUpdatedAt ? `Live prices · updated ${time.format(markets.dataUpdatedAt)}` : 'Live prices from CoinGecko'}
              {markets.isFetching && ' · refreshing…'}
            </p>
          </div>
        </div>
        <label className="sr-only" htmlFor="currency">
          Display currency
        </label>
        <select id="currency" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className={btn}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c.toUpperCase()}
            </option>
          ))}
        </select>
        <button type="button" className={btn} onClick={() => qc.invalidateQueries({ queryKey: ['markets'] })} disabled={holdings.length === 0 || markets.isFetching} aria-label="Refresh prices">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={markets.isFetching ? 'animate-spin' : ''}>
            <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
          </svg>
        </button>
        <button type="button" className={btn} onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        <button type="button" onClick={() => setDialog({ open: true, editing: null })} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
          + Add coin
        </button>
      </header>

      {markets.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <span className="mr-auto">
            {markets.error.message} {markets.data ? 'Showing the last known prices.' : ''}
          </span>
          <button type="button" onClick={() => markets.refetch()} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {holdings.length === 0 ? (
        <section className="grid flex-1 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="max-w-sm">
            <p className="text-4xl" aria-hidden>
              🪙
            </p>
            <h2 className="mt-3 text-lg font-bold">Your portfolio is empty</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Add the coins you own with the amount and buy price. Prices update every minute; your data stays in this browser.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setDialog({ open: true, editing: null })} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-brand-400">
                Add your first coin
              </button>
              <button type="button" onClick={() => replaceAll(DEMO_HOLDINGS)} className={btn}>
                Load demo portfolio
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className={btn}>
                Import JSON
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <SummaryCards t={sum} currency={currency} loading={firstLoad} />
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Suspense fallback={chartFallback}>
                <HistoryChart data={history} currency={currency} />
              </Suspense>
            </div>
            <Suspense fallback={chartFallback}>
              <AllocationChart rows={rows} currency={currency} />
            </Suspense>
          </div>
          <HoldingsTable rows={rows} currency={currency} loading={firstLoad} onEdit={(id) => setDialog({ open: true, editing: holdings.find((h) => h.coinId === id) ?? null })} onRemove={removeCoin} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={exportJson}>
              Export JSON
            </button>
            <button type="button" className={btn} onClick={() => fileRef.current?.click()}>
              Import JSON
            </button>
          </div>
        </>
      )}

      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={importJson} data-testid="import-file" />

      <footer className="mt-auto pt-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Prices by{' '}
        <a href="https://www.coingecko.com" className="underline" rel="noreferrer" target="_blank">
          CoinGecko
        </a>{' '}
        · Not financial advice · Built by Cemal Deniz Ulucak with the help of Claude
      </footer>

      <HoldingDialog open={dialog.open} editing={dialog.editing} currency={currency} onSave={save} onClose={() => setDialog({ open: false, editing: null })} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
