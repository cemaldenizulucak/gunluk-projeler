import { useState } from 'react';
import { amount, money, percent, trendClass } from '../lib/format';
import { sortRows, type SortKey } from '../lib/portfolio';
import type { Currency, HoldingRow } from '../lib/types';
import { CoinIcon } from './CoinIcon';
import { Sparkline } from './Sparkline';

interface Props {
  rows: HoldingRow[];
  currency: Currency;
  loading: boolean;
  onEdit: (coinId: string) => void;
  onRemove: (coinId: string) => void;
}

const COLS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'name', label: 'Coin' },
  { key: 'change24h', label: '24h', className: 'text-right' },
  { key: 'value', label: 'Value', className: 'text-right' },
  { key: 'pnl', label: 'Profit / loss', className: 'text-right' },
];

export function HoldingsTable({ rows, currency, loading, onEdit, onRemove }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'value', dir: 'desc' });
  const sorted = sortRows(rows, sort.key, sort.dir);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }));

  return (
    <section aria-labelledby="holdings-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 id="holdings-title" className="px-4 pt-4 text-sm font-semibold">
        Holdings
      </h2>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {COLS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className={`px-3 py-2 sm:px-4 font-medium ${c.className ?? 'text-left'} ${c.key === 'change24h' || c.key === 'pnl' ? 'hidden sm:table-cell' : ''}`}
                >
                  <button type="button" onClick={() => toggle(c.key)} className="inline-flex items-center gap-1 rounded hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:text-white">
                    {c.label}
                    <span aria-hidden className={sort.key === c.key ? '' : 'opacity-0'}>
                      {sort.dir === 'asc' ? '▲' : '▼'}
                    </span>
                  </button>
                </th>
              ))}
              <th scope="col" className="hidden px-3 py-2 sm:px-4 text-right font-medium md:table-cell">
                7 days
              </th>
              <th scope="col" className="px-2 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const h = r.holding;
              return (
                <tr key={h.coinId} data-testid="holding-row" className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-3 sm:px-4">
                    <div className="flex items-center gap-3">
                      <CoinIcon src={r.image} symbol={h.symbol} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{h.name}</p>
                        <p className="tabular truncate text-xs text-slate-500 dark:text-slate-400">
                          {amount(h.amount)} {h.symbol.toUpperCase()}
                          <span className="hidden sm:inline"> · {loading && r.price === null ? '…' : money(r.price, currency)}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`tabular hidden px-3 py-3 sm:px-4 text-right font-medium sm:table-cell ${trendClass(r.change24h)}`}>{percent(r.change24h)}</td>
                  <td className="tabular px-3 py-3 sm:px-4 text-right">
                    <p className="font-semibold">{money(r.value, currency)}</p>
                    <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">{percent(r.share * 100, false)}</p>
                    <p className={`text-xs sm:hidden ${trendClass(r.pnl)}`}>{percent(r.pnlPct)} P/L</p>
                  </td>
                  <td className={`tabular hidden px-3 py-3 sm:px-4 text-right sm:table-cell ${trendClass(r.pnl)}`}>
                    <p className="font-semibold">{money(r.pnl, currency, { sign: true })}</p>
                    <p className="text-xs">{percent(r.pnlPct)}</p>
                  </td>
                  <td className="hidden px-3 py-3 sm:px-4 text-right md:table-cell">
                    <span className="inline-block">
                      <Sparkline data={r.sparkline} />
                    </span>
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" onClick={() => onEdit(h.coinId)} aria-label={`Edit ${h.name}`} className="rounded-lg p-1.5 text-slate-500 sm:p-2 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:bg-slate-800 dark:hover:text-white">
                        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" /></svg>
                      </button>
                      <button type="button" onClick={() => onRemove(h.coinId)} aria-label={`Remove ${h.name}`} className="rounded-lg p-1.5 text-slate-500 sm:p-2 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:bg-rose-950/50">
                        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
