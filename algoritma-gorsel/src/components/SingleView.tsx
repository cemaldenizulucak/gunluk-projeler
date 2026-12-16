import { useMemo } from 'react';
import { usePlayback, usePlaybackKeys } from '../hooks';
import { describeFrame, formatNumber } from '../lib/describe';
import { record } from '../lib/trace';
import type { AlgorithmInfo } from '../lib/types';
import { Bars, Legend } from './Bars';
import { Transport } from './Transport';

export function SingleView({ algo, input, speed }: { algo: AlgorithmInfo; input: number[]; speed: number }) {
  const trace = useMemo(() => record(algo, input), [algo, input]);
  const pb = usePlayback(trace.frames.length, speed);
  usePlaybackKeys(pb);
  const frame = trace.frames[pb.index]!;
  const max = Math.max(...input);
  const caption = describeFrame(frame, pb.index, pb.last);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="card flex min-w-0 flex-col gap-4" aria-label="Visualisation">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{algo.name}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {input.length} items · {formatNumber(trace.frames.length - 2)} steps in total
          </p>
        </div>
        <Bars frame={frame} max={max} label={`${algo.name}, step ${pb.index} of ${pb.last}: ${caption}`} className="h-64 sm:h-80" showValues={input.length <= 24} />
        <p className="min-h-5 text-sm font-medium" data-testid="caption">
          {caption}
        </p>
        {/* Announce steps only when the user moves manually; announcing during playback would flood screen readers. */}
        <p className="sr-only" aria-live="polite">
          {pb.playing ? '' : caption}
        </p>
        <Transport pb={pb} />
        <Legend />
      </section>

      <aside className="flex min-w-0 flex-col gap-4">
        <section className="card" aria-label="Counters">
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Comparisons" value={frame.comparisons} total={trace.totals.comparisons} />
            <Stat label="Swaps" value={frame.swaps} total={trace.totals.swaps} />
            <Stat label="Writes" value={frame.writes} total={trace.totals.writes} />
          </dl>
        </section>
        <section className="card" aria-label="Pseudocode">
          <h3 className="label">Pseudocode</h3>
          <ol className="font-mono text-[12.5px] leading-6">
            {algo.code.map((line, i) => (
              <li
                key={i}
                aria-current={frame.line === i ? 'step' : undefined}
                className="rounded px-2 whitespace-pre text-slate-600 aria-[current=step]:bg-amber-100 aria-[current=step]:font-semibold aria-[current=step]:text-slate-900 dark:text-slate-400 dark:aria-[current=step]:bg-amber-400/20 dark:aria-[current=step]:text-amber-200"
              >
                {line || ' '}
              </li>
            ))}
          </ol>
        </section>
        <AlgorithmCard algo={algo} />
      </aside>
    </div>
  );
}

function Stat({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2 py-2 dark:bg-slate-950">
      <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{label}</dt>
      <dd className="tabular text-xl font-bold">{formatNumber(value)}</dd>
      <dd className="tabular text-[11px] text-slate-500 dark:text-slate-400">of {formatNumber(total)}</dd>
    </div>
  );
}

export function AlgorithmCard({ algo }: { algo: AlgorithmInfo }) {
  const rows: [string, string][] = [
    ['Best', algo.best],
    ['Average', algo.average],
    ['Worst', algo.worst],
    ['Extra space', algo.space],
    ['Stable', algo.stable ? 'Yes' : 'No'],
    ['In place', algo.inPlace ? 'Yes' : 'No'],
  ];
  return (
    <section className="card" aria-label={`About ${algo.name}`}>
      <h3 className="label">How it works</h3>
      <p className="mb-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{algo.summary}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-slate-100 py-1 dark:border-slate-800">
            <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
            <dd className="font-mono font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
