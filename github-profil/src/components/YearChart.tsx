import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reposByYear } from '../lib/stats';
import type { GitHubRepo } from '../lib/types';

export function YearChart({ repos }: { repos: GitHubRepo[] }) {
  const data = reposByYear(repos);
  const peak = data.reduce((best, d) => (d.count > (best?.count ?? -1) ? d : best), data[0]);
  return (
    <section aria-labelledby="year-title" className="card">
      <h2 id="year-title" className="font-semibold">Repos created per year</h2>
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No repositories yet.</p>
      ) : (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Busiest year: <strong>{peak?.year}</strong> with {peak?.count} new repos
          </p>
          <div className="mt-2 h-44" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <XAxis dataKey="year" tickLine={false} axisLine={false} fontSize={11} stroke="currentColor" className="text-slate-500" />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="currentColor" className="text-slate-500" />
                <Tooltip cursor={{ fill: 'rgba(99,102,241,0.08)' }} formatter={(v) => [String(v), 'repos']} />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="sr-only">
            <caption>Repos created per year</caption>
            <tbody>
              {data.map((d) => (
                <tr key={d.year}><th scope="row">{d.year}</th><td>{d.count}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
