import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heatmap } from './components/Heatmap';
import { HabitForm } from './components/HabitForm';
import { HabitRow } from './components/HabitRow';
import { TodayPanel } from './components/TodayPanel';
import { useTheme } from './hooks/useTheme';
import { useToday } from './hooks/useToday';
import { makeBackup, parseBackup } from './lib/backup';
import { addDays, type DayKey } from './lib/dates';
import { downloadText } from './lib/download';
import { COLORS, completionRate, currentStreak, dayScores, isScheduled, level, type Habit } from './lib/habits';
import { sampleHabits } from './lib/sample';
import { useHabits, type HabitDraft } from './store';

type Editing = { mode: 'new' } | { mode: 'edit'; habit: Habit } | null;

export default function App() {
  const today = useToday();
  const { theme, toggle: toggleTheme } = useTheme();
  const habits = useHabits((s) => s.habits);
  const removed = useHabits((s) => s.removed);
  const actions = useHabits.getState();
  const [editing, setEditing] = useState<Editing>(null);
  const [selectedId, setSelectedId] = useState<string | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const active = habits.filter((h) => !h.archived);
  const archivedCount = habits.length - active.length;
  const listed = showArchived ? habits : active;
  const selected = selectedId === 'all' ? null : (habits.find((h) => h.id === selectedId) ?? null);

  // "N" opens the new-habit form from anywhere except text fields.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (editing || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditing({ mode: 'new' });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  // Undo toast disappears after a few seconds.
  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => useHabits.setState({ removed: null }), 8000);
    return () => window.clearTimeout(t);
  }, [removed]);

  const from = addDays(today, -7 * 53);
  const scores = useMemo(() => dayScores(habits, from, today), [habits, from, today]);

  const stats = useMemo(() => {
    const rates = active.map((h) => completionRate(h, today)).filter((r): r is number => r !== null);
    const totalDone = active.reduce((n, h) => n + h.done.length, 0);
    const top = active.reduce<{ name: string; streak: number } | null>((best, h) => {
      const s = currentStreak(h, today);
      return s > (best?.streak ?? 0) ? { name: h.name, streak: s } : best;
    }, null);
    return {
      rate: rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100) : null,
      totalDone,
      top,
    };
  }, [active, today]);

  const save = (draft: HabitDraft) => {
    if (editing?.mode === 'edit') actions.update(editing.habit.id, draft);
    else actions.add(draft, today);
    setEditing(null);
  };

  const exportData = () => {
    downloadText(`steady-habits-${today}.json`, JSON.stringify(makeBackup(habits), null, 2));
    setNotice({ kind: 'info', text: `Exported ${habits.length} habit${habits.length === 1 ? '' : 's'}.` });
  };

  const importFile = async (file: File) => {
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setNotice({ kind: 'error', text: `Import failed: ${result.error}` });
      return;
    }
    actions.replaceAll(result.habits);
    setSelectedId('all');
    setNotice({ kind: 'info', text: `Imported ${result.habits.length} habit${result.habits.length === 1 ? '' : 's'}.` });
  };

  const describeAll = useCallback(
    (day: DayKey) => {
      const s = scores.get(day);
      if (!s || (s.planned === 0 && s.done === 0)) return 'nothing planned';
      return `${s.done} of ${s.planned} habit${s.planned === 1 ? '' : 's'} done`;
    },
    [scores],
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-600 text-xl font-black text-white" aria-hidden="true">
            S
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Steady</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Small habits, every day. Saved on this device.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={exportData} disabled={habits.length === 0}>
            Export
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Import backup file"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })} aria-keyshortcuts="N">
            + New habit
          </button>
        </div>
      </header>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`mb-4 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            notice.kind === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200'
              : 'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" className="font-semibold" onClick={() => setNotice(null)} aria-label="Dismiss message">
            ✕
          </button>
        </div>
      )}

      {habits.length === 0 ? (
        <section className="card mx-auto mt-10 max-w-lg py-10 text-center">
          <p className="text-4xl" aria-hidden="true">
            🌱
          </p>
          <h2 className="mt-3 text-lg font-semibold">No habits yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Add one small thing you want to do regularly. Tick it off each day and watch the streak and the calendar fill up.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })}>
              Add your first habit
            </button>
            <button type="button" className="btn" onClick={() => actions.replaceAll(sampleHabits(today))}>
              Try sample data
            </button>
          </div>
        </section>
      ) : (
        <>
          <section aria-label="Summary" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Active habits" value={String(active.length)} />
            <Stat label="30-day completion" value={stats.rate === null ? '–' : `${stats.rate}%`} />
            <Stat label="Longest current streak" value={stats.top ? `${stats.top.streak} 🔥` : '0'} hint={stats.top?.name} />
            <Stat label="Check-ins all time" value={stats.totalDone.toLocaleString('en-US')} />
          </section>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <TodayPanel habits={habits} today={today} onToggle={(id) => actions.toggle(id, today)} />

            <section className="card min-w-0" aria-labelledby="heatmap-title">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="heatmap-title" className="text-lg font-semibold">
                  {selected ? `${selected.emoji} ${selected.name}` : 'All habits'} · last 12 months
                </h2>
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">Show</span>
                  <select className="field w-auto" value={selected ? selected.id : 'all'} onChange={(e) => setSelectedId(e.target.value)} aria-label="Heatmap habit">
                    <option value="all">All habits</option>
                    {habits.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {selected ? (
                <Heatmap
                  key={selected.id}
                  today={today}
                  color={COLORS[selected.color]}
                  label={`${selected.name} calendar. Use arrow keys to move, Enter to mark a day done or not done.`}
                  levelOf={(d) => (selected.done.includes(d) ? 4 : 0)}
                  describe={(d) => (selected.done.includes(d) ? 'done' : isScheduled(selected, d) && d >= selected.createdAt ? 'not done' : 'day off')}
                  onActivate={selected.archived ? undefined : (d) => actions.toggle(selected.id, d)}
                />
              ) : (
                <Heatmap today={today} color={COLORS.teal} label="All habits calendar. Use arrow keys to move between days." levelOf={(d) => level(scores.get(d))} describe={describeAll} />
              )}
              {selected && !selected.archived && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Tip: click any past day to fix a missed check-in.</p>}
            </section>
          </div>

          <section className="mt-6" aria-labelledby="habits-title">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="habits-title" className="text-lg font-semibold">
                Your habits
              </h2>
              {archivedCount > 0 && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                  Show archived ({archivedCount})
                </label>
              )}
            </div>
            {listed.length === 0 ? (
              <p className="card text-sm text-slate-500 dark:text-slate-400">All habits are archived. Tick "Show archived" to bring one back.</p>
            ) : (
              <ul className="space-y-3">
                {listed.map((h, i) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    today={today}
                    selected={selected?.id === h.id}
                    first={i === 0}
                    last={i === listed.length - 1}
                    onToggle={(d) => actions.toggle(h.id, d)}
                    onSelect={() => setSelectedId(selected?.id === h.id ? 'all' : h.id)}
                    onEdit={() => setEditing({ mode: 'edit', habit: h })}
                    onArchive={() => actions.setArchived(h.id, !h.archived)}
                    onDelete={() => {
                      actions.remove(h.id);
                      if (selected?.id === h.id) setSelectedId('all');
                    }}
                    onMove={(delta) => actions.move(h.id, delta)}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {removed && (
        <div role="status" className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit items-center gap-4 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          Deleted “{removed.habit.name}”.
          <button type="button" className="font-semibold text-teal-300 underline dark:text-teal-700" onClick={actions.undoRemove}>
            Undo
          </button>
        </div>
      )}

      {editing && (
        <HabitForm
          initial={editing.mode === 'edit' ? { name: editing.habit.name, emoji: editing.habit.emoji, color: editing.habit.color, days: editing.habit.days } : undefined}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card py-3">
      <p className="label mb-0.5">{label}</p>
      <p className="tabular text-2xl font-bold">{value}</p>
      {hint && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}
