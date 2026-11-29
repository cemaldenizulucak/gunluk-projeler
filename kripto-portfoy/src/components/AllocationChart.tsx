import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { money, percent } from '../lib/format';
import type { Currency, HoldingRow } from '../lib/types';

export const SLICE_COLORS = ['#f59e0b', '#6366f1', '#10b981', '#ec4899', '#0ea5e9', '#a855f7', '#14b8a6', '#f97316', '#84cc16', '#64748b'];

export function AllocationChart({ rows, currency }: { rows: HoldingRow[]; currency: Currency }) {
  const data = rows
    .filter((r) => (r.value ?? 0) > 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    .map((r) => ({ name: r.holding.symbol.toUpperCase(), full: r.holding.name, value: r.value ?? 0, share: r.share }));

  return (
    <section aria-labelledby="alloc-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 id="alloc-title" className="text-sm font-semibold">
        Allocation
      </h2>
      {data.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-500">Waiting for prices…</p>
      ) : (
        <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row lg:flex-col">
          <div className="h-44 w-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {data.map((d, i) => (
                    <Cell key={d.name} fill={SLICE_COLORS[i % SLICE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => money(Number(v), currency)}
                  contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgb(0 0 0 / .15)', color: '#0f172a' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="w-full space-y-1.5 text-sm">
            {data.map((d, i) => (
              <li key={d.name} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SLICE_COLORS[i % SLICE_COLORS.length] }} />
                <span className="font-medium">{d.name}</span>
                <span className="truncate text-slate-500 dark:text-slate-400">{d.full}</span>
                <span className="tabular ml-auto font-medium">{percent(d.share * 100, false)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
