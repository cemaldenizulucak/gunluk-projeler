import type { Hunk } from '../engine/diff';
import type { Choice } from '../engine/merge';
import { lineRange, plural } from '../lib/words';

const CHOICES: [Choice, string][] = [['old', 'Old'], ['new', 'New'], ['both', 'Both']];

export interface MoveNote {
  /** Hunk with the other end of the moved block. */
  other: number;
  text: string;
  problem: string | null;
  /** Choice that puts the block back in the result exactly once. */
  fix: Choice;
}

interface Props {
  hunk: Hunk;
  index: number;
  count: number;
  choice: Choice | null;
  active: boolean;
  notes: MoveNote[];
  onChoose: (choice: Choice | null) => void;
  onFix: (hunk: number, choice: Choice) => void;
  onGo: (hunk: number) => void;
}

function describe({ a0, a1, b0, b1 }: Hunk) {
  if (a0 === a1) return `${plural(b1 - b0, 'line')} added, new ${lineRange(b0, b1)}`;
  if (b0 === b1) return `${plural(a1 - a0, 'line')} removed, old ${lineRange(a0, a1)}`;
  const [was, now] = [lineRange(a0, a1), lineRange(b0, b1)];
  const start = was[0]!.toUpperCase() + was.slice(1);
  return was === now ? `${start} changed` : `${start} changed, now ${now}`;
}

export function HunkHead({ hunk, index, count, choice, active, notes, onChoose, onFix, onGo }: Props) {
  return (
    <div
      role="group"
      aria-label={`Change ${index + 1} of ${count}`}
      className={`border-y border-line px-3 py-1 ${active ? 'bg-ink text-page' : 'bg-bar'}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-sm">
          <strong className="mr-2 font-semibold">{index + 1}</strong>
          <span className={active ? '' : 'text-muted'}>{describe(hunk)}</span>
        </p>
        <div className="flex items-center gap-0.5 text-sm" role="group" aria-label="Keep in the result">
          <span className={`mr-1.5 ${active ? '' : 'text-muted'}`}>Keep</span>
          {CHOICES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={choice === id}
              onClick={() => onChoose(choice === id ? null : id)}
              className={`h-8 rounded border px-2.5 font-medium ${
                choice === id
                  ? active ? 'border-page bg-page text-ink' : 'border-ink bg-ink text-page'
                  : active ? 'border-edge hover:border-page' : 'border-edge bg-page hover:bg-line'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {notes.map((note, i) => (
        <div key={i} className={`my-1 flex flex-wrap items-center gap-x-3 rounded px-2 text-sm ${note.problem ? 'bg-warn text-ink' : active ? '' : 'text-moved'}`}>
          <span className="py-1">{note.problem ?? note.text}</span>
          <button type="button" className="py-1 font-semibold underline underline-offset-2" onClick={() => onGo(note.other)}>Go to change {note.other + 1}</button>
          {note.problem && (
            <button type="button" className="py-1 font-semibold underline underline-offset-2" onClick={() => onFix(note.other, note.fix)}>
              Keep {note.fix} there
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
