import { memo } from 'react';
import { barState, type BarState } from '../lib/trace';
import type { Frame } from '../lib/types';

const COLORS: Record<BarState, string> = {
  idle: 'bg-sky-500 dark:bg-sky-400',
  compare: 'bg-amber-400',
  swap: 'bg-rose-500',
  write: 'bg-violet-500',
  pivot: 'bg-fuchsia-500',
  sorted: 'bg-emerald-500',
  dim: 'bg-slate-300 dark:bg-slate-700',
};

export const LEGEND: { state: BarState; label: string }[] = [
  { state: 'compare', label: 'Comparing' },
  { state: 'swap', label: 'Swapping' },
  { state: 'write', label: 'Writing' },
  { state: 'pivot', label: 'Pivot / min' },
  { state: 'sorted', label: 'In place' },
  { state: 'dim', label: 'Outside active range' },
];

interface Props {
  frame: Frame;
  max: number;
  label: string;
  className?: string;
  showValues?: boolean;
}

export const Bars = memo(function Bars({ frame, max, label, className = 'h-72', showValues }: Props) {
  const n = frame.values.length;
  const gap = n > 60 ? 'gap-px' : n > 25 ? 'gap-0.5' : 'gap-1';
  return (
    <div role="img" aria-label={label} className={`flex items-end ${gap} ${className}`}>
      {Array.from(frame.values, (v, i) => {
        const state = barState(frame, i);
        return (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end" data-state={state}>
            <div
              className={`w-full rounded-t-sm transition-[height] duration-75 motion-reduce:transition-none ${COLORS[state]}`}
              style={{ height: `${Math.max(2, (v / max) * 100)}%` }}
            />
            {showValues && <span className="tabular mt-1 text-center text-[10px] leading-none text-slate-500 dark:text-slate-400">{v}</span>}
          </div>
        );
      })}
    </div>
  );
});

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
      {LEGEND.map((l) => (
        <li key={l.state} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-sm ${COLORS[l.state]}`} aria-hidden />
          {l.label}
        </li>
      ))}
    </ul>
  );
}
