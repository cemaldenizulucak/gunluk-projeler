import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { percent } from '../lib/format';
import { languageColor } from '../lib/languages';
import { languageBreakdown, type LanguageMetric } from '../lib/stats';
import type { GitHubRepo } from '../lib/types';

export function LanguageChart({ repos, onPick }: { repos: GitHubRepo[]; onPick: (lang: string) => void }) {
  const [metric, setMetric] = useState<LanguageMetric>('repos');
  const data = languageBreakdown(repos.filter((r) => !r.fork), metric);

  return (
    <section aria-labelledby="lang-title" className="card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lang-title" className="font-semibold">Languages</h2>
        <div role="radiogroup" aria-label="Measure languages by" className="flex gap-1">
          {(['repos', 'stars'] as const).map((m) => (
            <label key={m} className="choice px-2.5 py-1 text-xs">
              <input type="radio" name="lang-metric" className="sr-only" checked={metric === m} onChange={() => setMetric(m)} />
              by {m}
            </label>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">
          {metric === 'stars' ? 'No stars on original repos yet.' : 'No language data on original repos.'}
        </p>
      ) : (
        <div className="mt-2 grid items-center gap-4 sm:grid-cols-[180px_1fr]">
          <div className="mx-auto h-44 w-44" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="language" innerRadius="58%" outerRadius="100%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
                  {data.map((d) => (
                    <Cell key={d.language} fill={languageColor(d.language === 'Other' ? null : d.language)} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [`${String(v)} ${metric}`, String(n)]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul aria-label="Language breakdown" className="space-y-1.5 text-sm">
            {data.map((d) => (
              <li key={d.language}>
                <button
                  type="button"
                  disabled={d.language === 'Other'}
                  onClick={() => onPick(d.language)}
                  className="flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-left hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent dark:hover:bg-slate-800"
                  title={d.language === 'Other' ? undefined : `Show only ${d.language} repos`}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: languageColor(d.language === 'Other' ? null : d.language) }} />
                  <span className="flex-1 truncate">{d.language}</span>
                  <span className="tabular text-slate-500">{d.value}</span>
                  <span className="tabular w-10 text-right font-medium">{percent(d.share)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
