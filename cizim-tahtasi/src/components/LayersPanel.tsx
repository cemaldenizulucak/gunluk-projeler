import { resolveColor, type Theme } from '../lib/render';
import { shapeLabel, type Shape } from '../lib/shapes';

interface Props {
  shapes: readonly Shape[];
  selectedId: string | null;
  theme: Theme;
  onSelect: (id: string | null) => void;
  onDelete: (id: string) => void;
}

/** Keyboard/screen-reader friendly view of the board: every shape, topmost first. */
export function LayersPanel({ shapes, selectedId, theme, onSelect, onDelete }: Props) {
  const ordered = [...shapes].reverse();
  return (
    <section aria-labelledby="layers-title" className="flex min-h-0 flex-col">
      <h2 id="layers-title" className="label">
        Shapes <span className="tabular font-normal">({shapes.length})</span>
      </h2>
      {ordered.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Nothing drawn yet.</p>
      ) : (
        <ul className="-mx-1 min-h-0 space-y-0.5 overflow-y-auto" aria-label="Shapes on the board">
          {ordered.map((s) => {
            const selected = s.id === selectedId;
            return (
              <li key={s.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(selected ? null : s.id)}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-left text-sm focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none ${
                    selected ? 'bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: resolveColor(s.color, theme) }} />
                  <span className="truncate">{shapeLabel(s)}</span>
                </button>
                <button
                  type="button"
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none dark:hover:bg-red-950"
                  aria-label={`Delete ${shapeLabel(s)}`}
                  onClick={() => onDelete(s.id)}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
