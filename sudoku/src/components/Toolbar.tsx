import type { Dispatch, ReactNode } from 'react';
import type { Action, Game } from '../lib/game';

interface Props {
  game: Game;
  locked: boolean;
  dispatch: Dispatch<Action>;
}

function Tool({ label, keys, onClick, disabled, pressed, children }: { label: string; keys: string; onClick: () => void; disabled?: boolean; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-keyshortcuts={keys}
      title={`${label} (${keys})`}
      className={`flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:outline-none disabled:opacity-40 ${
        pressed ? 'bg-teal-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <span aria-hidden className="text-lg leading-none">
        {children}
      </span>
      {label}
    </button>
  );
}

export function Toolbar({ game, locked, dispatch }: Props) {
  const play = game.mode === 'play';
  const canUndo = game.past.length > 0 && (!locked || game.status === 'revealed');
  return (
    <div className="grid grid-cols-6 gap-1" role="toolbar" aria-label="Tools">
      <Tool label="Undo" keys="Control+Z" disabled={!canUndo} onClick={() => dispatch({ type: 'undo' })}>
        ↶
      </Tool>
      <Tool label="Redo" keys="Control+Y" disabled={locked || game.future.length === 0} onClick={() => dispatch({ type: 'redo' })}>
        ↷
      </Tool>
      <Tool label="Erase" keys="Backspace" disabled={locked} onClick={() => dispatch({ type: 'erase' })}>
        ⌫
      </Tool>
      <Tool label="Notes" keys="N" disabled={locked || !play} pressed={play && game.notesMode} onClick={() => dispatch({ type: 'toggle-notes' })}>
        ✎
      </Tool>
      <Tool label="Auto notes" keys="A" disabled={locked || !play} onClick={() => dispatch({ type: 'auto-notes' })}>
        ⋯
      </Tool>
      <Tool label="Hint" keys="H" disabled={locked || !play} onClick={() => dispatch({ type: 'hint' })}>
        💡
      </Tool>
    </div>
  );
}
