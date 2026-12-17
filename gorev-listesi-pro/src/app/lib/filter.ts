import { daysBetween, dueState } from './dates';
import { PRIORITY_RANK, Priority, SortKey, Task, View } from './types';

export interface TaskFilter {
  view: View;
  query: string;
  priority: Priority | 'any';
  tag: string | null;
}

export function matchesView(t: Task, view: View, today: string): boolean {
  if (view === 'done') return t.done;
  if (t.done) return false;
  switch (view) {
    case 'inbox':
      return true;
    case 'today':
      // Today also shows what slipped, so nothing overdue disappears from the daily list.
      return t.due !== null && daysBetween(today, t.due) <= 0;
    case 'upcoming':
      return t.due !== null && daysBetween(today, t.due) >= 0 && daysBetween(today, t.due) <= 7;
    case 'overdue':
      return dueState(t.due, today) === 'overdue';
  }
}

export function matchesQuery(t: Task, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return q
    .split(/\s+/)
    .every(
      (word) =>
        t.title.toLowerCase().includes(word) ||
        t.notes.toLowerCase().includes(word) ||
        t.tags.some((tag) => `#${tag}`.includes(word)),
    );
}

export function filterTasks(tasks: readonly Task[], f: TaskFilter, today: string): Task[] {
  return tasks.filter(
    (t) =>
      matchesView(t, f.view, today) &&
      (f.priority === 'any' || t.priority === f.priority) &&
      (f.tag === null || t.tags.includes(f.tag)) &&
      matchesQuery(t, f.query),
  );
}

// No due date sorts after every real date.
const dueKey = (t: Task) => t.due ?? '9999-12-31';

const comparators: Record<SortKey, (a: Task, b: Task) => number> = {
  smart: (a, b) =>
    dueKey(a).localeCompare(dueKey(b)) ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    b.createdAt - a.createdAt,
  due: (a, b) => dueKey(a).localeCompare(dueKey(b)) || b.createdAt - a.createdAt,
  priority: (a, b) =>
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || dueKey(a).localeCompare(dueKey(b)),
  created: (a, b) => b.createdAt - a.createdAt,
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
};

/** Returns a new array; completed tasks are always ordered by completion time, newest first. */
export function sortTasks(tasks: readonly Task[], key: SortKey): Task[] {
  const cmp = comparators[key];
  return [...tasks].sort((a, b) =>
    a.done && b.done ? (b.completedAt ?? 0) - (a.completedAt ?? 0) : cmp(a, b),
  );
}

export function countByView(tasks: readonly Task[], today: string): Record<View, number> {
  const counts: Record<View, number> = { inbox: 0, today: 0, upcoming: 0, overdue: 0, done: 0 };
  for (const t of tasks)
    for (const v of Object.keys(counts) as View[]) if (matchesView(t, v, today)) counts[v]++;
  return counts;
}

/** All tags in use on open tasks, with counts, most used first. */
export function tagCounts(tasks: readonly Task[]): { tag: string; count: number }[] {
  const m = new Map<string, number>();
  for (const t of tasks) if (!t.done) for (const tag of t.tags) m.set(tag, (m.get(tag) ?? 0) + 1);
  return [...m]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
