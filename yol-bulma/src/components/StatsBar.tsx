import { ALGORITHMS } from '../lib/algorithms';
import { totalFrames, useLab } from '../lib/store';
import { formatCost, formatMs } from '../lib/format';

const STATUS_TEXT = { idle: 'Ready', running: 'Searching…', paused: 'Paused', done: 'Done' } as const;

export function StatsBar() {
  const { result, frame, status, computeMs, algorithm } = useLab();
  const visitedShown = result ? Math.min(frame, result.visited.length) : 0;
  const finished = result !== null && frame >= totalFrames(result);

  return (
    <section aria-label="Search result" className="card">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className={`pill ${status === 'running' ? 'pill-live' : ''}`}>{STATUS_TEXT[status]}</span>
        <Stat label="Algorithm" value={ALGORITHMS[result?.algorithm ?? algorithm].short} />
        <Stat label="Cells explored" value={result ? `${visitedShown} / ${result.visited.length}` : '—'} />
        <Stat label="Path length" value={result?.found ? `${result.path.length - 1} steps` : '—'} />
        <Stat label="Path cost" value={result?.found ? formatCost(result.cost) : '—'} />
        <Stat label="Compute time" value={result ? formatMs(computeMs) : '—'} />
      </div>
      <div role="status" aria-live="polite" className="mt-3 text-sm">
        {!result && <p className="text-slate-500 dark:text-slate-400">Draw some walls (or generate a maze), then press Visualize.</p>}
        {finished && result.found && (
          <p className="text-emerald-700 dark:text-emerald-400">
            Path found: {result.path.length - 1} steps, cost {formatCost(result.cost)}, after exploring {result.visited.length} cells.
          </p>
        )}
        {finished && !result.found && (
          <p className="text-rose-700 dark:text-rose-400">No path: the goal is walled off. Remove a wall or move the goal and try again.</p>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
      <div className="tabular font-semibold">{value}</div>
    </div>
  );
}
