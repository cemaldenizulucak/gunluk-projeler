import type { Summary } from '../lib/market';
import { changeOf } from '../lib/market';
import { formatCompact, formatPct } from '../lib/format';
import type { Currency, Period } from '../lib/types';

interface Props {
  summary: Summary;
  period: Period;
  currency: Currency;
  onSelect: (id: string) => void;
}

const pctClass = (v: number | null) => (v === null ? '' : v > 0 ? 'text-green-600 dark:text-green-400' : v < 0 ? 'text-red-600 dark:text-red-400' : '');

export function SummaryBar({ summary, period, currency, onSelect }: Props) {
  const { up, down, flat, weightedChange, best, worst } = summary;
  const total = up + down + flat || 1;
  return (
    <section aria-label="Market summary" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Card label={`Market (${period}, cap-weighted)`}>
        <span className={`tabular text-lg font-bold ${pctClass(weightedChange)}`}>{formatPct(weightedChange)}</span>
      </Card>
      <Card label="Breadth">
        <div className="flex items-center gap-2">
          <span className="tabular text-sm font-semibold">
            <span className="text-green-600 dark:text-green-400">{up}▲</span> <span className="text-red-600 dark:text-red-400">{down}▼</span>
          </span>
          <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700" role="img" aria-label={`${up} up, ${down} down, ${flat} flat`}>
            <span className="bg-green-600" style={{ width: `${(up / total) * 100}%` }} />
            <span className="bg-slate-400" style={{ width: `${(flat / total) * 100}%` }} />
            <span className="bg-red-600" style={{ width: `${(down / total) * 100}%` }} />
          </div>
        </div>
      </Card>
      <Card label="Top gainer">
        {best ? (
          <button type="button" className="text-left text-sm font-semibold hover:underline" onClick={() => onSelect(best.id)}>
            {best.symbol.toUpperCase()} <span className={`tabular ${pctClass(changeOf(best, period))}`}>{formatPct(changeOf(best, period))}</span>
          </button>
        ) : (
          '–'
        )}
      </Card>
      <Card label="Top loser">
        {worst ? (
          <button type="button" className="text-left text-sm font-semibold hover:underline" onClick={() => onSelect(worst.id)}>
            {worst.symbol.toUpperCase()} <span className={`tabular ${pctClass(changeOf(worst, period))}`}>{formatPct(changeOf(worst, period))}</span>
          </button>
        ) : (
          '–'
        )}
      </Card>
      <p className="col-span-2 text-xs text-slate-500 sm:col-span-4 dark:text-slate-400">
        {summary.count} coins · total market cap {formatCompact(summary.totalMarketCap, currency)} · 24h volume {formatCompact(summary.totalVolume, currency)}
      </p>
    </section>
  );
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="mb-1 text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{label}</div>
      {children}
    </div>
  );
}
