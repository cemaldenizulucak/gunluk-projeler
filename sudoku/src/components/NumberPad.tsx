import type { Dispatch } from 'react';
import type { Action } from '../lib/game';

interface Props {
  counts: number[];
  notesMode: boolean;
  disabled: boolean;
  dispatch: Dispatch<Action>;
}

/** On-screen digits for touch screens. Shows how many of each digit are still missing. */
export function NumberPad({ counts, notesMode, disabled, dispatch }: Props) {
  return (
    <div className="grid grid-cols-9 gap-1 sm:gap-1.5" role="group" aria-label="Number pad">
      {Array.from({ length: 9 }, (_, k) => {
        const n = k + 1;
        const left = Math.max(0, 9 - (counts[n] ?? 0));
        return (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => dispatch({ type: 'input', n })}
            aria-label={`${notesMode ? 'Note' : 'Enter'} ${n}, ${left} left`}
            className={`flex flex-col items-center rounded-lg border py-1.5 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:outline-none disabled:opacity-40 ${
              left === 0
                ? 'border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-600'
                : 'border-slate-300 bg-white hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
            } ${notesMode ? 'text-base italic' : 'text-xl'}`}
          >
            <span>{n}</span>
            <span className="text-[10px] font-medium text-slate-400 tabular">{left}</span>
          </button>
        );
      })}
    </div>
  );
}
