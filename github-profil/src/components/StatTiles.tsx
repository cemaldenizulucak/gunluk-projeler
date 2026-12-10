import { compact } from '../lib/format';
import type { Totals } from '../lib/stats';

export function StatTiles({ totals, publicRepos }: { totals: Totals; publicRepos: number }) {
  const tiles = [
    { label: 'Public repos', value: compact(publicRepos), hint: `${totals.original} original · ${totals.forked} ${totals.forked === 1 ? 'fork' : 'forks'}` },
    { label: 'Total stars', value: compact(totals.stars), hint: 'on original repos' },
    { label: 'Total forks', value: compact(totals.forks), hint: 'of original repos' },
    { label: 'Languages', value: String(totals.languages), hint: 'primary languages used' },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="card">
          <dt className="label">{t.label}</dt>
          <dd className="tabular text-2xl font-bold">{t.value}</dd>
          <dd className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.hint}</dd>
        </div>
      ))}
    </dl>
  );
}
