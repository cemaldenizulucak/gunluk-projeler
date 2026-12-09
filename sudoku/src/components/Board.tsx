import { memo, useEffect, useRef, type Dispatch } from 'react';
import { isGiven, type Action, type Game } from '../lib/game';
import { PEERS, bit, colOf, rowOf } from '../lib/sudoku';

interface Props {
  game: Game;
  conflicts: Set<number>;
  wrong: Set<number>;
  dispatch: Dispatch<Action>;
  hidden: boolean;
}

/** The 9×9 board. Cells are buttons with a roving tabindex: Tab enters the board once, arrows move inside it. */
export function Board({ game, conflicts, wrong, dispatch, hidden }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const sel = game.selected;
  const selValue = sel !== null ? game.values[sel] : 0;
  const peers = sel !== null ? new Set(PEERS[sel]) : new Set<number>();

  // Keep DOM focus on the selected cell while the board has focus (arrow keys, hints that jump).
  useEffect(() => {
    const root = ref.current;
    if (!root || sel === null || !root.contains(document.activeElement)) return;
    root.querySelector<HTMLButtonElement>(`[data-cell="${sel}"]`)?.focus();
  }, [sel]);

  return (
    <div
      ref={ref}
      role="grid"
      aria-label={game.mode === 'edit' ? 'Puzzle editor' : 'Sudoku board'}
      aria-rowcount={9}
      aria-colcount={9}
      className="relative grid aspect-square w-full touch-manipulation grid-cols-9 overflow-hidden rounded-lg border-2 border-slate-800 bg-slate-800 select-none dark:border-slate-400 dark:bg-slate-400"
    >
      {Array.from({ length: 9 }, (_, r) => (
        <div role="row" key={r} className="contents">
          {Array.from({ length: 9 }, (_, c) => {
            const i = r * 9 + c;
            return (
              <Cell
                key={i}
                i={i}
                value={game.values[i]!}
                notes={game.notes[i]!}
                given={isGiven(game, i)}
                edit={game.mode === 'edit'}
                selected={sel === i}
                peer={peers.has(i)}
                same={!!selValue && game.values[i] === selValue}
                conflict={conflicts.has(i)}
                wrong={wrong.has(i)}
                hinted={game.hint?.cell === i}
                hidden={hidden}
                onSelect={dispatch}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

interface CellProps {
  i: number;
  value: number;
  notes: number;
  given: boolean;
  edit: boolean;
  selected: boolean;
  peer: boolean;
  same: boolean;
  conflict: boolean;
  wrong: boolean;
  hinted: boolean;
  hidden: boolean;
  onSelect: Dispatch<Action>;
}

const Cell = memo(function Cell(p: CellProps) {
  const r = rowOf(p.i);
  const c = colOf(p.i);
  const bg = p.selected
    ? 'bg-teal-200 dark:bg-teal-600'
    : p.conflict || p.wrong
      ? 'bg-rose-100 dark:bg-rose-950'
      : p.same
        ? 'bg-teal-100 dark:bg-teal-800/60'
        : p.peer
          ? 'bg-slate-100 dark:bg-slate-700/70'
          : 'bg-white dark:bg-slate-900';
  const text = p.hidden
    ? 'text-transparent'
    : p.conflict || p.wrong
      ? 'text-rose-600 dark:text-rose-400'
      : p.given || p.edit
        ? 'text-slate-900 dark:text-slate-100'
        : 'text-teal-700 dark:text-teal-300';
  // Thicker gaps between 3×3 boxes come from margins over the dark board background.
  const gaps = `${c % 3 === 2 && c < 8 ? 'mr-[2px]' : 'mr-px'} ${r % 3 === 2 && r < 8 ? 'mb-[2px]' : 'mb-px'} ${c === 8 ? 'mr-0' : ''} ${r === 8 ? 'mb-0' : ''}`;
  const label = `Row ${r + 1}, column ${c + 1}, ${p.hidden ? 'hidden' : p.value ? `${p.value}${p.given ? ', given' : ''}${p.conflict ? ', conflict' : p.wrong ? ', incorrect' : ''}` : p.notes ? `empty, notes ${noteList(p.notes)}` : 'empty'}`;
  return (
    <div role="gridcell" className={`relative ${gaps}`} aria-selected={p.selected}>
      <button
        type="button"
        data-cell={p.i}
        tabIndex={p.selected ? 0 : -1}
        aria-label={label}
        onClick={() => p.onSelect({ type: 'select', cell: p.i })}
        className={`flex h-full w-full items-center justify-center text-[clamp(1rem,5.2vw,1.85rem)] leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-inset ${bg} ${text} ${p.given ? 'font-bold' : 'font-medium'} ${p.hinted ? 'animate-pulse' : ''}`}
      >
        {p.hidden ? null : p.value ? (
          p.value
        ) : p.notes ? (
          <span aria-hidden className="grid h-full w-full grid-cols-3 grid-rows-3 p-0.5 text-[clamp(0.45rem,1.9vw,0.7rem)] font-semibold text-slate-500 dark:text-slate-400">
            {Array.from({ length: 9 }, (_, k) => (
              <span key={k} className="flex items-center justify-center">
                {p.notes & bit(k + 1) ? k + 1 : ''}
              </span>
            ))}
          </span>
        ) : null}
      </button>
    </div>
  );
});

function noteList(mask: number) {
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) if (mask & bit(n)) out.push(n);
  return out.join(' ');
}
