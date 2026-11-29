import { money, percent, trendClass } from '../lib/format';
import type { Currency, Totals } from '../lib/types';

function Stat({ label, value, sub, subClass, loading }: { label: string; value: string; sub?: string; subClass?: string; loading?: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      {loading ? (
        <div className="mt-2 h-7 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      ) : (
        <p className="tabular mt-1 text-2xl font-bold">{value}</p>
      )}
      {sub && !loading && <p className={`tabular mt-0.5 text-sm font-medium ${subClass ?? ''}`}>{sub}</p>}
    </div>
  );
}

export function SummaryCards({ t, currency, loading }: { t: Totals; currency: Currency; loading: boolean }) {
  return (
    <section aria-label="Portfolio summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Stat label="Total value" value={money(t.value, currency)} sub={`${t.pricedCount} ${t.pricedCount === 1 ? 'coin' : 'coins'} priced`} subClass="text-slate-500 dark:text-slate-400" loading={loading} />
      <Stat label="Profit / loss" value={money(t.pnl, currency, { sign: true })} sub={`${percent(t.pnlPct)} vs cost ${money(t.cost, currency)}`} subClass={trendClass(t.pnl)} loading={loading} />
      <Stat label="Last 24 hours" value={money(t.change24h, currency, { sign: true })} sub={percent(t.change24hPct)} subClass={trendClass(t.change24h)} loading={loading} />
    </section>
  );
}
