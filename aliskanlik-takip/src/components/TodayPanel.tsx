import { formatLong, type DayKey } from '../lib/dates';
import { COLORS, currentStreak, dueOn, type Habit } from '../lib/habits';

interface Props {
  habits: Habit[];
  today: DayKey;
  onToggle: (id: string) => void;
}

/** Checklist of what is planned for today, with a progress ring. */
export function TodayPanel({ habits, today, onToggle }: Props) {
  const due = dueOn(habits, today);
  const doneCount = due.filter((h) => h.done.includes(today)).length;
  const ratio = due.length ? doneCount / due.length : 0;
  const R = 26;
  const C = 2 * Math.PI * R;

  return (
    <section className="card" aria-labelledby="today-title">
      <div className="flex items-center gap-4">
        <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${doneCount} of ${due.length} done today`}>
          <circle cx="32" cy="32" r={R} fill="none" strokeWidth="7" className="stroke-slate-200 dark:stroke-slate-800" />
          <circle
            cx="32"
            cy="32"
            r={R}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            className="stroke-teal-500 transition-[stroke-dashoffset] duration-500"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - ratio)}
            transform="rotate(-90 32 32)"
          />
          <text x="32" y="37" textAnchor="middle" className="fill-current text-sm font-bold">
            {due.length ? `${doneCount}/${due.length}` : '–'}
          </text>
        </svg>
        <div>
          <h2 id="today-title" className="text-lg font-semibold">
            Today
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{formatLong(today)}</p>
          <p className="mt-0.5 text-sm font-medium" role="status">
            {due.length === 0 ? 'Nothing planned today. Enjoy the day off.' : doneCount === due.length ? 'All done for today 🎉' : `${due.length - doneCount} left`}
          </p>
        </div>
      </div>

      {due.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {due.map((h) => {
            const did = h.done.includes(today);
            const streak = currentStreak(h, today);
            return (
              <li key={h.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={did}
                  onClick={() => onToggle(h.id)}
                  className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:outline-none dark:border-slate-800 dark:hover:bg-slate-800/60"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-xs font-bold text-white"
                    style={{ borderColor: COLORS[h.color], background: did ? COLORS[h.color] : 'transparent' }}
                  >
                    {did ? '✓' : ''}
                  </span>
                  <span className="text-lg" aria-hidden="true">
                    {h.emoji}
                  </span>
                  <span className={`flex-1 truncate ${did ? 'text-slate-400 line-through' : ''}`}>{h.name}</span>
                  <span className="tabular text-xs text-slate-500 dark:text-slate-400" aria-label={`streak ${streak}`}>
                    {streak > 0 ? `🔥 ${streak}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
