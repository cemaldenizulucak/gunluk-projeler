import { DIFFICULTIES, DIFFICULTY_LABEL } from '../lib/generator';
import { formatTime } from '../lib/format';
import type { Stats } from '../lib/game';

export function StatsCard({ stats }: { stats: Stats }) {
  const played = DIFFICULTIES.reduce((s, d) => s + stats[d].played, 0);
  return (
    <section className="card" aria-labelledby="stats-title">
      <h2 id="stats-title" className="label">
        Your stats
      </h2>
      {played === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No finished games yet. Your best times per level will show up here.</p>
      ) : (
        <table className="w-full text-sm tabular">
          <thead>
            <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
              <th className="font-medium">Level</th>
              <th className="text-right font-medium">Won</th>
              <th className="text-right font-medium">Best</th>
            </tr>
          </thead>
          <tbody>
            {DIFFICULTIES.map((d) => (
              <tr key={d} className="border-t border-slate-100 dark:border-slate-800">
                <td className="py-1">{DIFFICULTY_LABEL[d]}</td>
                <td className="py-1 text-right">
                  {stats[d].won}/{stats[d].played}
                </td>
                <td className="py-1 text-right">{stats[d].bestMs === null ? '–' : formatTime(stats[d].bestMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
