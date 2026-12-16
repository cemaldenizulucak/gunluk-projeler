import { useId, useState, type FormEvent } from 'react';
import { ALGORITHMS } from '../lib/algorithms';
import { MAX_SIZE, MIN_SIZE, parseCustom, PATTERNS, type Pattern } from '../lib/input';
import { MAX_SPEED, MIN_SPEED, type Settings } from '../lib/settings';
import type { AlgorithmId } from '../lib/types';
import { ShuffleIcon } from './Icons';

interface Props {
  settings: Settings;
  input: number[];
  onChange: (patch: Partial<Settings>) => void;
  onShuffle: () => void;
}

/** Speed slider is logarithmic: 0..100 maps to 1..1000 steps per second. */
export const speedToSlider = (speed: number) => Math.round((Math.log10(speed) / Math.log10(MAX_SPEED)) * 100);
export const sliderToSpeed = (pos: number) => Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(10 ** ((pos / 100) * Math.log10(MAX_SPEED)))));

export function SettingsPanel({ settings: s, input, onChange, onShuffle }: Props) {
  const id = useId();
  const [text, setText] = useState(() => (s.custom ? s.custom.join(', ') : ''));
  const [error, setError] = useState<string | null>(null);

  const submitCustom = (e: FormEvent) => {
    e.preventDefault();
    const r = parseCustom(text);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    onChange({ custom: r.values });
  };

  const toggleRace = (algo: AlgorithmId, on: boolean) => {
    const next = ALGORITHMS.map((a) => a.id).filter((x) => (x === algo ? on : s.race.includes(x)));
    if (next.length >= 2) onChange({ race: next });
  };

  return (
    <section className="card grid gap-4 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]" aria-label="Settings">
      {s.mode === 'single' ? (
        <div>
          <label className="label" htmlFor={`${id}-algo`}>
            Algorithm
          </label>
          <select id={`${id}-algo`} className="field" value={s.algo} onChange={(e) => onChange({ algo: e.target.value as AlgorithmId })}>
            {ALGORITHMS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <fieldset>
          <legend className="label">Racers (at least 2)</legend>
          <div className="flex flex-wrap gap-1.5">
            {ALGORITHMS.map((a) => (
              <label key={a.id} className="chip">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={s.race.includes(a.id)}
                  disabled={s.race.includes(a.id) && s.race.length <= 2}
                  onChange={(e) => toggleRace(a.id, e.target.checked)}
                />
                {a.name.replace(' sort', '')}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div>
        <label className="label" htmlFor={`${id}-data`}>
          Data
        </label>
        <div className="flex gap-2">
          <select
            id={`${id}-data`}
            className="field"
            value={s.custom ? 'custom' : s.pattern}
            onChange={(e) => (e.target.value === 'custom' ? onChange({ custom: input }) : onChange({ pattern: e.target.value as Pattern, custom: null }))}
          >
            {PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom values</option>
          </select>
          <button type="button" className="btn shrink-0" onClick={onShuffle} title="New array (N)" aria-keyshortcuts="N">
            <ShuffleIcon />
            <span className="sr-only sm:not-sr-only">New</span>
          </button>
        </div>
      </div>

      <div>
        <label className="label" htmlFor={`${id}-size`}>
          Size: <span className="tabular text-slate-900 dark:text-slate-100">{input.length}</span>
        </label>
        <input
          id={`${id}-size`}
          type="range"
          min={MIN_SIZE}
          max={MAX_SIZE}
          value={s.custom ? input.length : s.size}
          disabled={!!s.custom}
          onChange={(e) => onChange({ size: Number(e.target.value) })}
        />
      </div>

      <div>
        <label className="label" htmlFor={`${id}-speed`}>
          Speed: <span className="tabular text-slate-900 dark:text-slate-100">{s.speed}</span> steps/s
        </label>
        <input id={`${id}-speed`} type="range" min={0} max={100} value={speedToSlider(s.speed)} onChange={(e) => onChange({ speed: sliderToSpeed(Number(e.target.value)) })} />
      </div>

      {s.custom && (
        <form className="md:col-span-2 xl:col-span-4" onSubmit={submitCustom} noValidate>
          <label className="label" htmlFor={`${id}-custom`}>
            Your numbers (1–999, comma or space separated)
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-custom`}
              className="field font-mono"
              value={text}
              placeholder="38, 7, 91, 15, 64"
              onChange={(e) => setText(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? `${id}-err` : undefined}
            />
            <button type="submit" className="btn btn-primary shrink-0">
              Use
            </button>
          </div>
          {error && (
            <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
