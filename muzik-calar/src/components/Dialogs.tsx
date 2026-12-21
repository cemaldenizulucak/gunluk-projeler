import { useEffect, useRef } from 'react';
import { usePlayer } from '../store/player';
import { XIcon } from './Icons';

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Play / pause'],
  ['← / →', 'Seek 5 seconds'],
  ['↑ / ↓', 'Volume'],
  ['N / P', 'Next / previous track'],
  ['M', 'Mute'],
  ['R', 'Repeat: off → all → one'],
  ['1 2 3', 'Spectrum / waveform / radial'],
  ['F', 'Full screen'],
  ['D', 'Demo track'],
  ['?', 'This list'],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // Keep Tab inside the dialog (it only has one focusable control).
      if (e.key === 'Tab') {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        className="card w-full max-w-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="help-title" className="font-semibold">
            Keyboard shortcuts
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <XIcon />
          </button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd className="text-slate-600 dark:text-slate-300">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function Errors() {
  const errors = usePlayer((s) => s.errors);
  const dismiss = usePlayer((s) => s.dismissError);
  return (
    <div role="alert" className="flex flex-col gap-2 empty:hidden">
      {errors.map((msg, i) => (
        <div key={`${i}-${msg}`} className="flex items-start gap-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
          <p className="flex-1">{msg}</p>
          <button type="button" className="shrink-0 rounded p-0.5 hover:bg-rose-200/60 dark:hover:bg-rose-900" onClick={() => dismiss(i)} aria-label="Dismiss">
            <XIcon width={16} height={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
