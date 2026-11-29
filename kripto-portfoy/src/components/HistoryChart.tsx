import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, percent, trendClass } from '../lib/format';
import type { Currency } from '../lib/types';

const day = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const full = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function HistoryChart({ data, currency }: { data: { t: number; value: number }[]; currency: Currency }) {
  const first = data[0]?.value ?? 0;
  const last = data[data.length - 1]?.value ?? 0;
  const pct = first > 0 ? ((last - first) / first) * 100 : null;
  const up = last >= first;
  const color = up ? '#10b981' : '#f43f5e';

  return (
    <section aria-labelledby="hist-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="hist-title" className="text-sm font-semibold">
          Portfolio value · 7 days
        </h2>
        {data.length > 0 && <span className={`tabular text-sm font-medium ${trendClass(pct)}`}>{percent(pct)}</span>}
      </div>
      {data.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-500">Waiting for prices…</p>
      ) : (
        <div className="mt-2 h-52 lg:h-[22rem]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(t) => day.format(t)} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis domain={['auto', 'auto']} tickFormatter={(v) => money(Number(v), currency, { compact: true })} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={56} />
              <Tooltip
                labelFormatter={(t) => full.format(Number(t))}
                formatter={(v) => [money(Number(v), currency), 'Value']}
                contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 8px 24px rgb(0 0 0 / .15)', color: '#0f172a' }}
              />
              <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill="url(#fill)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
