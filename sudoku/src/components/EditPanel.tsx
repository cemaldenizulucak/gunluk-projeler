import { useState } from 'react';
import type { SolveReport } from '../lib/tasks';
import { countClues, conflicts, parseGrid, type Grid } from '../lib/sudoku';

interface Props {
  grid: Grid;
  busy: boolean;
  report: { kind: 'error' | 'info'; text: string } | null;
  onSolve: (mode: 'play' | 'solve') => void;
  onLoad: (grid: Grid) => void;
  onClear: () => void;
  onCancel: () => void;
}

export function EditPanel({ grid, busy, report, onSolve, onLoad, onClear, onCancel }: Props) {
  const [text, setText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const clues = countClues(grid);
  const clash = conflicts(grid).size > 0;

  return (
    <section className="card space-y-3" aria-labelledby="edit-title">
      <div>
        <h2 id="edit-title" className="text-base font-semibold">
          Enter your own puzzle
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Type the clues from a newspaper or app (arrows to move, 1-9 to fill, Backspace to clear). The solver checks that it has exactly one
          solution.
        </p>
      </div>
      <p className="text-sm tabular" aria-live="polite">
        <span className="font-semibold">{clues}</span> clues
        {clash && <span className="ml-2 text-rose-600 dark:text-rose-400">· duplicate digits</span>}
        {!clash && clues > 0 && clues < 17 && <span className="ml-2 text-amber-600 dark:text-amber-400">· under 17 clues is never unique</span>}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary" disabled={busy || clues === 0} onClick={() => onSolve('play')}>
          Play this puzzle
        </button>
        <button type="button" className="btn" disabled={busy || clues === 0} onClick={() => onSolve('solve')}>
          {busy ? 'Solving…' : 'Solve instantly'}
        </button>
      </div>
      {report && (
        <p role={report.kind === 'error' ? 'alert' : 'status'} className={`rounded-md px-3 py-2 text-sm ${report.kind === 'error' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200'}`}>
          {report.text}
        </p>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = parseGrid(text);
          if (!parsed) {
            setPasteError('Paste 81 characters: digits for clues, 0 or . for empty cells.');
            return;
          }
          setPasteError(null);
          setText('');
          onLoad(parsed);
        }}
      >
        <label htmlFor="paste" className="label">
          Or paste 81 characters
        </label>
        <textarea
          id="paste"
          className="field h-16 resize-none font-mono text-xs"
          placeholder="53..7....6..195....98....6.8...6...3…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={!!pasteError}
          aria-describedby={pasteError ? 'paste-error' : undefined}
        />
        {pasteError && (
          <p id="paste-error" className="text-xs text-rose-600 dark:text-rose-400">
            {pasteError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn" disabled={!text.trim()}>
            Load
          </button>
          <button type="button" className="btn" onClick={onClear} disabled={clues === 0}>
            Clear board
          </button>
          <button type="button" className="btn ml-auto" onClick={onCancel}>
            Back to my game
          </button>
        </div>
      </form>
    </section>
  );
}

/** Turns a solver report into a sentence (and whether the puzzle is playable). */
export function describeReport(r: SolveReport): { ok: boolean; text: string } {
  if (r.aborted) return { ok: false, text: 'The search took too long and was stopped. Check the clues.' };
  if (r.count === 0) return { ok: false, text: 'This puzzle has no solution. Check the clues for a typo.' };
  const speed = `${r.ms < 1 ? '<1' : Math.round(r.ms)} ms, ${r.steps.toLocaleString('en-US')} guesses`;
  if (r.count > 1) return { ok: false, text: `More than one solution exists (${speed}), so it is not a proper Sudoku.` };
  return { ok: true, text: `Unique solution found in ${speed}.` };
}
