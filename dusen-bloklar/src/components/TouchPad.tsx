import type { Input } from '../engine/game';
import type { Controls } from '../engine/controls';

const PADS: readonly { input: Input; label: string; icon: string }[] = [
  { input: 'L', label: 'Move left', icon: '←' },
  { input: 'S', label: 'Fall faster', icon: '↓' },
  { input: 'R', label: 'Move right', icon: '→' },
  { input: 'X', label: 'Turn', icon: '↻' },
  { input: 'D', label: 'Use drill', icon: '⛏' },
  { input: 'H', label: 'Drop', icon: '⤓' },
];

/** On-screen buttons for phones and tablets. Holding a direction repeats, like a key. */
export function TouchPad({ controls, drills, disabled }: { controls: Controls; drills: number; disabled: boolean }) {
  return (
    <div className="grid grid-cols-6 gap-1.5 lg:hidden" role="group" aria-label="Touch controls">
      {PADS.map(({ input, label, icon }) => (
        <button
          key={input}
          className="pad"
          aria-label={label}
          disabled={disabled || (input === 'D' && drills === 0)}
          onPointerDown={(event) => {
            controls.press(input);
            // Keeps the release event even if the finger slides off the button.
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={() => controls.release(input)}
          onPointerCancel={() => controls.release(input)}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            // detail 0 = activated by keyboard or a screen reader, without pointer events.
            if (event.detail !== 0) return;
            controls.press(input);
            controls.release(input);
          }}
        >
          <span aria-hidden="true">{icon}</span>
        </button>
      ))}
    </div>
  );
}
