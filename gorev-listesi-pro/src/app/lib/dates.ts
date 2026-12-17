const pad = (n: number) => String(n).padStart(2, '0');

/** Date → local YYYY-MM-DD (no UTC shift, so "today" is the user's today). */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** YYYY-MM-DD → local midnight Date, or null when the string is not a real calendar date. */
export function parseIsoDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return toIsoDate(d) === s ? d : null;
}

export function addDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  if (!d) throw new Error(`Invalid date: ${iso}`);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). DST-safe because it rounds. */
export function daysBetween(from: string, to: string): number {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  if (!a || !b) throw new Error('Invalid date');
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export type DueState = 'none' | 'overdue' | 'today' | 'soon' | 'later';

export function dueState(due: string | null, today: string): DueState {
  if (!due) return 'none';
  const diff = daysBetween(today, due);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= 7) return 'soon';
  return 'later';
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Short human label: "Today", "Tomorrow", "Yesterday", "3 days overdue", "Fri", "Mon, Jan 5". */
export function formatDue(due: string, today: string): string {
  const diff = daysBetween(today, due);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < 0) return `${-diff} days overdue`;
  const d = parseIsoDate(due)!;
  if (diff < 7) return WEEKDAYS[d.getDay()];
  const t = parseIsoDate(today)!;
  const base = `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === t.getFullYear() ? base : `${base}, ${d.getFullYear()}`;
}
