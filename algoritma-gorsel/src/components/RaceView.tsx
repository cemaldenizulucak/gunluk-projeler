import { useMemo } from 'react';
import { usePlayback, usePlaybackKeys } from '../hooks';
import { getAlgorithm } from '../lib/algorithms';
import { formatNumber } from '../lib/describe';
import { rankRace } from '../lib/race';
import { record } from '../lib/trace';
import type { AlgorithmId } from '../lib/types';
import { Bars, Legend } from './Bars';
import { Transport } from './Transport';

/**
 * Every algorithm sorts the same input on one shared clock: one tick = one recorded step
 * (a compare, swap or write; a few cheap bookkeeping steps mark ranges and pivots), so the one that finishes first really did the least work.
 */
export function RaceView({ ids, input, speed }: { ids: AlgorithmId[]; input: number[]; speed: number }) {
  const lanes = useMemo(() => ids.map((id) => ({ algo: getAlgorithm(id), trace: record(getAlgorithm(id), input) })), [ids, input]);
  const ranking = useMemo(() => rankRace(lanes.map((l) => ({ id: l.algo.id, steps: l.trace.frames.length - 2 }))), [lanes]);
  const length = Math.max(...lanes.map((l) => l.trace.frames.length));
  const pb = usePlayback(length, speed);
  usePlaybackKeys(pb);
  const max = Math.max(...input);
  const done = pb.index >= pb.last;

  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-3" aria-label="Race controls">
        <Transport pb={pb} />
        <Legend />
      </section>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Race lanes">
        {lanes.map(({ algo, trace }) => {
          const frame = trace.frames[Math.min(pb.index, trace.frames.length - 1)]!;
          const steps = trace.frames.length - 2;
          const finished = pb.index >= trace.frames.length - 1;
          const place = ranking.get(algo.id)!;
          const progress = Math.min(1, pb.index / Math.max(1, trace.frames.length - 1));
          return (
            <li key={algo.id} className="card flex flex-col gap-3" aria-label={algo.name}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{algo.name}</h3>
                {finished ? (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${place === 1 ? 'bg-amber-400 text-amber-950' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'}`}>
                    #{place} · {formatNumber(steps)} steps
                  </span>
                ) : (
                  <span className="tabular text-xs text-slate-500 dark:text-slate-400">{Math.round(progress * 100)}%</span>
                )}
              </div>
              <Bars frame={frame} max={max} label={`${algo.name}: ${finished ? 'finished' : `${Math.round(progress * 100)}% done`}`} className="h-36" />
              <div className="h-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800" aria-hidden>
                <div className="h-full bg-indigo-500" style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="tabular flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{formatNumber(frame.comparisons)} cmp</span>
                <span>{formatNumber(frame.swaps)} swaps</span>
                <span>{formatNumber(frame.writes)} writes</span>
              </p>
            </li>
          );
        })}
      </ul>

      {done && (
        <section className="card overflow-x-auto" aria-label="Results">
          <h2 className="mb-2 font-semibold">Results on {input.length} items</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 uppercase dark:text-slate-400">
              <tr>
                <th className="py-1 pr-3">#</th>
                <th className="py-1 pr-3">Algorithm</th>
                <th className="py-1 pr-3 text-right">Steps</th>
                <th className="py-1 pr-3 text-right">Comparisons</th>
                <th className="py-1 pr-3 text-right">Swaps</th>
                <th className="py-1 pr-3 text-right">Writes</th>
                <th className="py-1">Worst case</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {[...lanes]
                .sort((a, b) => ranking.get(a.algo.id)! - ranking.get(b.algo.id)!)
                .map(({ algo, trace }) => (
                  <tr key={algo.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3 font-bold">{ranking.get(algo.id)}</td>
                    <td className="py-1.5 pr-3">{algo.name}</td>
                    <td className="py-1.5 pr-3 text-right">{formatNumber(trace.frames.length - 2)}</td>
                    <td className="py-1.5 pr-3 text-right">{formatNumber(trace.totals.comparisons)}</td>
                    <td className="py-1.5 pr-3 text-right">{formatNumber(trace.totals.swaps)}</td>
                    <td className="py-1.5 pr-3 text-right">{formatNumber(trace.totals.writes)}</td>
                    <td className="py-1.5 font-mono">{algo.worst}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
