import { ALGORITHM_IDS, ALGORITHMS } from '../lib/algorithms';
import { SIZES, type SizeName } from '../lib/grid';
import { useShallow } from 'zustand/react/shallow';
import { useLab, type LabState, type Speed, type Tool } from '../lib/store';

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: 'wall', label: 'Wall', key: '1' },
  { id: 'weight', label: 'Heavy ×5', key: '2' },
  { id: 'erase', label: 'Eraser', key: '3' },
];

// Everything the panel needs except the animation frame, so it does not re-render 60 times a second.
const pick = ({ frame: _frame, result: _result, computeMs: _ms, comparison: _cmp, grid: _grid, ...rest }: LabState) => rest;

export function ControlPanel() {
  const s = useLab(useShallow(pick));
  const busy = s.status === 'running' || s.status === 'paused';

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="label">Algorithm</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {ALGORITHM_IDS.map((id) => (
            <label key={id} className="choice">
              <input type="radio" name="algorithm" value={id} checked={s.algorithm === id} onChange={() => s.set('algorithm', id)} className="sr-only" />
              {ALGORITHMS[id].short}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{ALGORITHMS[s.algorithm].about}</p>
      </fieldset>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Playback">
        {busy ? (
          <button className="btn btn-primary flex-1" onClick={s.status === 'running' ? s.pause : s.resume}>
            {s.status === 'running' ? 'Pause' : 'Resume'}
          </button>
        ) : (
          <button className="btn btn-primary flex-1" onClick={s.run} title="Shortcut: R">
            {s.status === 'done' ? 'Run again' : 'Visualize'}
          </button>
        )}
        <button className="btn" onClick={s.step} title="Advance one cell">
          Step
        </button>
        <button className="btn" onClick={s.skip} title="Jump to the result">
          Finish
        </button>
      </div>

      <fieldset>
        <legend className="label">Draw</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {TOOLS.map((t) => (
            <label key={t.id} className="choice" title={`Shortcut: ${t.key}`}>
              <input type="radio" name="tool" value={t.id} checked={s.tool === t.id} onChange={() => s.set('tool', t.id)} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Drag on the board to draw. Drag the green start or red goal to move them.</p>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Speed</span>
          <select className="field" value={s.speed} onChange={(e) => s.set('speed', e.target.value as Speed)}>
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </label>
        <label className="block">
          <span className="label">
            Board <span className="normal-case">{SIZES[s.size].cols}×{SIZES[s.size].rows}</span>
          </span>
          <select className="field" value={s.size} onChange={(e) => s.setSize(e.target.value as SizeName)}>
            {(Object.keys(SIZES) as SizeName[]).map((k) => (
              <option key={k} value={k} title={`${SIZES[k].cols}×${SIZES[k].rows} cells`}>
                {k[0]!.toUpperCase() + k.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={s.diagonal} onChange={(e) => s.set('diagonal', e.target.checked)} className="size-4 accent-teal-600" />
        Allow diagonal moves
      </label>

      <fieldset>
        <legend className="label">Board</legend>
        <div className="grid grid-cols-2 gap-1.5">
          <button className="btn" onClick={() => s.maze()}>
            Generate maze
          </button>
          <button className="btn" onClick={() => s.scatter()}>
            Random walls
          </button>
          <button className="btn" onClick={s.clearPath} title="Shortcut: C">
            Clear path
          </button>
          <button className="btn" onClick={() => s.clearBoard('all')}>
            Clear board
          </button>
        </div>
      </fieldset>
    </div>
  );
}
