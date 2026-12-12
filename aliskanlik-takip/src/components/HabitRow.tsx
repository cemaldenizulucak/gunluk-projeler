import { formatDay, formatLong, WEEKDAY_SHORT, weekday, type DayKey } from '../lib/dates';
import { bestStreak, completionRate, COLORS, currentStreak, describeDays, isScheduled, lastWeek, type Habit } from '../lib/habits';

interface Props {
  habit: Habit;
  today: DayKey;
  selected: boolean;
  first: boolean;
  last: boolean;
  onToggle: (day: DayKey) => void;
  onSelect: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onMove: (delta: -1 | 1) => void;
}

export function HabitRow({ habit, today, selected, first, last, onToggle, onSelect, onEdit, onArchive, onDelete, onMove }: Props) {
  const done = new Set(habit.done);
  const streak = currentStreak(habit, today);
  const best = bestStreak(habit, today);
  const rate = completionRate(habit, today);
  const color = COLORS[habit.color];

  return (
    <li className={`card flex flex-col gap-3 ${selected ? 'ring-2 ring-teal-500' : ''} ${habit.archived ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-xl" style={{ background: `${color}22` }} aria-hidden="true">
          {habit.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            <button type="button" className="text-left hover:underline focus-visible:underline focus-visible:outline-none" onClick={onSelect} aria-pressed={selected}>
              {habit.name}
            </button>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {describeDays(habit.days)}
            {habit.archived && ' · archived'}
          </p>
        </div>
        <dl className="grid w-full shrink-0 grid-cols-3 gap-3 text-center text-xs sm:w-auto">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Streak</dt>
            <dd className="tabular text-base font-bold" data-testid={`streak-${habit.id}`}>
              {streak}
              {streak >= 3 && <span aria-hidden="true">🔥</span>}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Best</dt>
            <dd className="tabular text-base font-bold">{best}</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">30 days</dt>
            <dd className="tabular text-base font-bold">{rate === null ? '–' : `${Math.round(rate * 100)}%`}</dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ol className="flex gap-1" aria-label={`${habit.name}, last 7 days`}>
          {lastWeek(today).map((day) => {
            const did = done.has(day);
            const planned = isScheduled(habit, day);
            return (
              <li key={day}>
                <button
                  type="button"
                  disabled={habit.archived}
                  aria-pressed={did}
                  aria-label={`${habit.name}, ${formatLong(day)}${planned ? '' : ' (day off)'}`}
                  title={formatDay(day)}
                  onClick={() => onToggle(day)}
                  className={`flex h-9 w-9 flex-col items-center justify-center rounded-md border text-[10px] leading-tight font-medium focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:outline-none disabled:cursor-not-allowed ${
                    did ? 'border-transparent text-white' : planned ? 'border-slate-300 dark:border-slate-700' : 'border-dashed border-slate-200 text-slate-400 dark:border-slate-800'
                  } ${day === today ? 'font-bold' : ''}`}
                  style={did ? { background: color } : undefined}
                >
                  <span>{WEEKDAY_SHORT[weekday(day)]!.slice(0, 2)}</span>
                  <span aria-hidden="true">{did ? '✓' : Number(day.slice(8))}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="flex gap-1">
          <button type="button" className="btn px-2" disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${habit.name} up`}>
            ↑
          </button>
          <button type="button" className="btn px-2" disabled={last} onClick={() => onMove(1)} aria-label={`Move ${habit.name} down`}>
            ↓
          </button>
          <button type="button" className="btn" onClick={onEdit} aria-label={`Edit ${habit.name}`}>
            Edit
          </button>
          <button type="button" className="btn" onClick={onArchive} aria-label={`${habit.archived ? 'Restore' : 'Archive'} ${habit.name}`}>
            {habit.archived ? 'Restore' : 'Archive'}
          </button>
          <button type="button" className="btn text-rose-600 dark:text-rose-400" onClick={onDelete} aria-label={`Delete ${habit.name}`}>
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}
