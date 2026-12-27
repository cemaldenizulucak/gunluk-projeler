import { toDay, toIso } from './engine/calendar';
import type { LinkType, Plan } from './engine/plan';
import { taskById } from './engine/plan';
import type { Driver } from './engine/schedule';

const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return (day: number) => f.format(day * 86_400_000);
};
export const shortDate = format({ day: 'numeric', month: 'short' });
export const longDate = format({
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const workingDays = (n: number) => count(n, 'working day');
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export const LINK_LABELS: Record<LinkType, string> = {
  FS: 'can start after it finishes',
  SS: 'can start after it starts',
  FF: 'can finish after it finishes',
  SF: 'can finish after it starts',
};

/** "“Plumbing” starts, plus 2 working days" */
function driverText(plan: Plan, driver: Driver): string {
  if (driver.kind === 'start') return 'the project starts';
  if (driver.kind === 'date') return `it is set to ${shortDate(toDay(driver.date))} or later`;
  const { from, type, lag } = driver.link;
  const verb = type === 'FS' || type === 'FF' ? 'finishes' : 'starts';
  const wait = lag ? `, ${lag > 0 ? 'plus' : 'minus'} ${workingDays(Math.abs(lag))}` : '';
  return `“${taskById(plan, from)?.name}” ${verb}${wait}`;
}

/** A sentence that says why the task cannot be earlier. */
export function explain(plan: Plan, drivers: readonly Driver[], milestone: boolean): string {
  const reasons = drivers.map((d) => driverText(plan, d));
  const what = milestone ? 'Reached' : 'Starts';
  if (drivers.length === 1 && drivers[0].kind === 'start') {
    return milestone ? 'Reached on day one.' : 'Starts with the project.';
  }
  if (drivers.every((d) => d.kind === 'date')) return `${what} here because ${reasons[0]}.`;
  const last = reasons.at(-1);
  const list = reasons.length > 1 ? `${reasons.slice(0, -1).join(', ')} and ${last}` : last;
  return `Held here by: ${list}.`;
}

export function localToday(now = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000;
}

export const isoToday = () => toIso(localToday());
