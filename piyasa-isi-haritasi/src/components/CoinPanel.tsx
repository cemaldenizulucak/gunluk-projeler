import { useEffect, useRef } from 'react';
import { changeOf } from '../lib/market';
import { formatCompact, formatPct, formatPrice } from '../lib/format';
import type { Coin, Currency, Period } from '../lib/types';

interface Props {
  coin: Coin;
  currency: Currency;
  onClose: () => void;
}

const PERIODS: Period[] = ['1h', '24h', '7d'];

export function CoinPanel({ coin, currency, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside aria-label={`${coin.name} details`} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="flex items-start gap-3">
        <img src={coin.image} alt="" width={36} height={36} className="h-9 w-9 rounded-full" loading="lazy" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{coin.name}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {coin.symbol.toUpperCase()} · Rank #{coin.market_cap_rank ?? '–'}
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none dark:hover:bg-slate-800"
        >
          ✕
        </button>
      </div>
      <p className="tabular mt-3 text-2xl font-bold">{formatPrice(coin.current_price, currency)}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {PERIODS.map((p) => {
          const v = changeOf(coin, p);
          return (
            <div key={p} className="rounded-lg bg-slate-100 py-2 dark:bg-slate-800">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">{p}</dt>
              <dd className={`tabular text-sm font-semibold ${v === null ? '' : v >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{formatPct(v)}</dd>
            </div>
          );
        })}
      </dl>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Market cap</dt>
          <dd className="tabular font-medium">{formatCompact(coin.market_cap, currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">24h volume</dt>
          <dd className="tabular font-medium">{formatCompact(coin.total_volume, currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Volume / market cap</dt>
          <dd className="tabular font-medium">
            {coin.market_cap && coin.total_volume ? `${((coin.total_volume / coin.market_cap) * 100).toFixed(1)}%` : '–'}
          </dd>
        </div>
      </dl>
      <a
        href={`https://www.coingecko.com/en/coins/${encodeURIComponent(coin.id)}`}
        target="_blank"
        rel="noreferrer"
        className="mt-4 inline-block text-sm font-medium text-amber-700 hover:underline dark:text-amber-400"
      >
        View on CoinGecko ↗
      </a>
    </aside>
  );
}
