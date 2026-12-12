import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { COLORS, COLOR_NAMES, EVERY_DAY, WEEKDAYS, type HabitColor } from '../lib/habits';
import type { HabitDraft } from '../store';

const EMOJIS = ['✅', '📚', '🚶', '💻', '🏋️', '🧘', '💧', '🥗', '😴', '✍️', '🎸', '🌱'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_LETTER = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
  initial?: HabitDraft;
  onSave: (draft: HabitDraft) => void;
  onClose: () => void;
}

/** Modal form for adding or editing a habit. Esc closes, focus is trapped inside. */
export function HabitForm({ initial, onSave, onClose }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [emoji, setEmoji] = useState(initial?.emoji ?? '✅');
  const [color, setColor] = useState<HabitColor>(initial?.color ?? 'emerald');
  const [days, setDays] = useState<number[]>(initial?.days ?? EVERY_DAY);
  const [errors, setErrors] = useState<{ name?: string; days?: string }>({});
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    nameRef.current?.focus();
    return () => previous?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const items = dialogRef.current.querySelectorAll<HTMLElement>('input, button, select');
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Give the habit a name.';
    else if (name.trim().length > 60) next.name = 'Keep the name under 60 characters.';
    if (days.length === 0) next.days = 'Pick at least one day.';
    setErrors(next);
    if (next.name) nameRef.current?.focus();
    if (Object.keys(next).length) return;
    onSave({ name, emoji, color, days });
  }

  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const same = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join();

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-slate-900"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {initial ? 'Edit habit' : 'New habit'}
        </h2>
        <form onSubmit={submit} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="habit-name" className="label">
              Name
            </label>
            <input
              ref={nameRef}
              id="habit-name"
              className="field"
              value={name}
              maxLength={80}
              placeholder="e.g. Read 20 pages"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'habit-name-error' : undefined}
              onChange={(e) => setName(e.target.value)}
            />
            {errors.name && (
              <p id="habit-name-error" className="mt-1 text-sm text-rose-600 dark:text-rose-400">
                {errors.name}
              </p>
            )}
          </div>

          <fieldset>
            <legend className="label">Icon</legend>
            <div className="grid grid-cols-6 gap-1.5">
              {EMOJIS.map((e) => (
                <label key={e} className="choice text-lg">
                  <input type="radio" name="emoji" value={e} checked={emoji === e} onChange={() => setEmoji(e)} className="sr-only" />
                  <span aria-label={`Icon ${e}`}>{e}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">Colour</legend>
            <div className="flex gap-2">
              {COLOR_NAMES.map((c) => (
                <label key={c} className="cursor-pointer rounded-full p-0.5 has-[:checked]:ring-2 has-[:checked]:ring-slate-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-500 dark:has-[:checked]:ring-white">
                  <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} className="sr-only" aria-label={c} />
                  <span className="block h-7 w-7 rounded-full" style={{ background: COLORS[c] }} />
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset aria-describedby={errors.days ? 'habit-days-error' : undefined}>
            <legend className="label">Repeat on</legend>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(
                [
                  ['Every day', EVERY_DAY],
                  ['Weekdays', WEEKDAYS],
                  ['3× a week', [1, 3, 5]],
                ] as const
              ).map(([text, preset]) => (
                <button
                  key={text}
                  type="button"
                  className={`pill ${same(days, [...preset]) ? 'pill-live' : ''}`}
                  aria-pressed={same(days, [...preset])}
                  onClick={() => setDays([...preset])}
                >
                  {text}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAY_ORDER.map((d) => (
                <label key={d} className="choice px-0 text-xs">
                  <input type="checkbox" checked={days.includes(d)} onChange={() => toggleDay(d)} className="sr-only" />
                  {DAY_LETTER[d]}
                </label>
              ))}
            </div>
            {errors.days && (
              <p id="habit-days-error" className="mt-1 text-sm text-rose-600 dark:text-rose-400">
                {errors.days}
              </p>
            )}
          </fieldset>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {initial ? 'Save changes' : 'Add habit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
