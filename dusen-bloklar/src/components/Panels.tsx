import { CRYSTALS_PER_DRILL, LAYERS_PER_LEVEL, MAX_DRILLS, PREVIEW, SPRINT_LAYERS, type Mode } from '../engine/game';
import type { Replay } from '../engine/replay';
import type { Snapshot } from '../engine/session';
import { formatClock, formatDay, formatFrames, formatScore, MODE_INFO, plural } from '../lib/format';
import type { GameRecord } from '../lib/records';
import { ShapePreview } from './ShapePreview';

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="tabular text-lg leading-tight font-bold sm:text-2xl">
        {value}
        {note && <span className="ml-1 text-xs font-normal text-stone-600 dark:text-stone-400">{note}</span>}
      </dd>
    </div>
  );
}

export function StatsPanel({ snap }: { snap: Snapshot }) {
  const sprint = snap.mode === 'sprint';
  return (
    <section className="card" aria-label="Run stats">
      <dl className="grid grid-cols-4 gap-3 lg:grid-cols-2">
        <Stat label="Score" value={formatScore(snap.score)} />
        <Stat label="Time" value={formatClock(snap.seconds)} />
        <Stat label="Layers" value={String(snap.layers)} note={sprint ? `/ ${SPRINT_LAYERS}` : undefined} />
        <Stat
          label="Level"
          value={String(snap.level)}
          note={sprint ? undefined : `${LAYERS_PER_LEVEL - (snap.layers % LAYERS_PER_LEVEL)} to go`}
        />
      </dl>
    </section>
  );
}

export function DrillPanel({ snap }: { snap: Snapshot }) {
  return (
    <section className="card" aria-label="Drill">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="label">Drill</h2>
        <span className="tabular text-sm font-semibold">{snap.drills} / {MAX_DRILLS} ready</span>
      </div>
      <div
        className="mt-2 flex gap-1.5"
        role="meter"
        aria-label="Crystals towards the next drill"
        aria-valuemin={0}
        aria-valuemax={CRYSTALS_PER_DRILL}
        aria-valuenow={snap.crystals}
      >
        {Array.from({ length: CRYSTALS_PER_DRILL }, (_, i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${i < snap.crystals ? 'bg-cyan-500 dark:bg-cyan-300' : 'bg-stone-200 dark:bg-stone-700'}`}
          />
        ))}
      </div>
      <p className="mt-2 hidden text-xs text-stone-600 lg:block dark:text-stone-400">
        Clear {CRYSTALS_PER_DRILL} crystals to earn a drill. Press <kbd>C</kbd> to bore out a whole column.
      </p>
    </section>
  );
}

export function NextPanel({ snap }: { snap: Snapshot }) {
  return (
    <section className="card" aria-label="Next rocks">
      <h2 className="label">Next</h2>
      <ol className="mt-2 flex min-h-12 items-center gap-3 lg:min-h-40 lg:flex-col lg:justify-around">
        {snap.queue.slice(0, PREVIEW).map((piece, i) => (
          <li key={i} className={i ? 'opacity-60' : ''}>
            <ShapePreview piece={piece} size={i ? 13 : 18} />
          </li>
        ))}
      </ol>
    </section>
  );
}

interface RecordsProps {
  mode: Mode;
  records: readonly GameRecord[];
  disabled: boolean;
  onWatch: (replay: Replay) => void;
}

export function RecordsPanel({ mode, records, disabled, onWatch }: RecordsProps) {
  return (
    <section className="card" aria-label="Best runs">
      <h2 className="label">Best runs · {MODE_INFO[mode].name}</h2>
      {records.length === 0 ? (
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          {mode === 'sprint' ? 'Finish a Sprint to set your first time.' : 'No runs yet. Your top five land here.'}
        </p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {records.map((record, i) => {
            const value = mode === 'sprint' ? formatFrames(record.frames) : formatScore(record.score);
            return (
              <li key={`${record.replay.seed}-${record.frames}-${i}`} className="flex items-center gap-2 text-sm">
                <span className="w-4 text-stone-600 dark:text-stone-400">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="tabular block font-semibold">{value}</span>
                  <span className="block text-xs text-stone-600 dark:text-stone-400">
                    {plural(record.layers, 'layer')} · {formatDay(record.date)}
                  </span>
                </span>
                <button
                  className="btn px-2 py-1 text-xs disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => onWatch(record.replay)}
                  aria-label={`Watch replay of ${value}`}
                >
                  Replay
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const KEYS: readonly (readonly [string, string])[] = [
  ['← →', 'Move'],
  ['↑ or X, Z', 'Turn right, left'],
  ['↓', 'Fall faster'],
  ['Space', 'Drop'],
  ['C', 'Use a drill'],
  ['P or Esc', 'Pause'],
  ['G, M', 'Landing guide, sound'],
];

export function KeysPanel() {
  return (
    <section className="card hidden lg:block" aria-label="Keyboard controls">
      <h2 className="label">Keys</h2>
      <dl className="mt-2 space-y-1 text-sm">
        {KEYS.map(([key, action]) => (
          <div key={key} className="flex justify-between gap-2">
            <dt><kbd>{key}</kbd></dt>
            <dd className="text-stone-600 dark:text-stone-400">{action}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
