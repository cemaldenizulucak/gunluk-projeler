import { toIso, weekday, type WorkCalendar } from './calendar';

export type Zoom = 'fit' | 'days' | 'weeks' | 'months';
/** Pixels per calendar day; "fit" depends on the plan and the window. */
export const DAY_WIDTH: Record<Exclude<Zoom, 'fit'>, number> = { days: 30, weeks: 12, months: 4 };

/** What the lower header row counts at this scale. */
export function unit(px: number): 'days' | 'weeks' | 'months' {
  return px >= 22 ? 'days' : px >= 4.5 ? 'weeks' : 'months';
}

export interface Tick {
  /** Day number at the left edge */
  day: number;
  /** Length in days */
  span: number;
  label: string;
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const parts = (day: number) => toIso(day).split('-').map(Number);

/** Cuts [from, to) wherever `key` changes. */
function runs(from: number, to: number, key: (day: number) => string | number): Tick[] {
  const ticks: Tick[] = [];
  let last: string | number | null = null;
  for (let day = from; day < to; day++) {
    const k = key(day);
    if (k === last) ticks[ticks.length - 1].span++;
    else ticks.push({ day, span: 1, label: '' });
    last = k;
  }
  return ticks;
}

/** The two header rows of the chart. Labels that would not fit are left empty. */
export function header(from: number, to: number, px: number): { top: Tick[]; bottom: Tick[] } {
  const months = runs(from, to, (d) => toIso(d).slice(0, 7));
  const wide = (t: Tick, room: number) => t.span * px >= room;
  if (unit(px) === 'months') {
    const years = runs(from, to, (d) => parts(d)[0]);
    return {
      top: years.map((t) => ({ ...t, label: wide(t, 40) ? String(parts(t.day)[0]) : '' })),
      bottom: months.map((t) => ({ ...t, label: wide(t, 34) ? MONTHS[parts(t.day)[1] - 1] : '' })),
    };
  }
  const bottom =
    unit(px) === 'weeks'
      ? runs(from, to, (d) => d - weekday(d))
      : Array.from({ length: to - from }, (_, i) => ({ day: from + i, span: 1, label: '' }));
  return {
    top: months.map((t) => {
      const [year, month] = parts(t.day);
      return { ...t, label: wide(t, 74) ? `${MONTHS[month - 1]} ${year}` : '' };
    }),
    bottom: bottom.map((t) => ({ ...t, label: wide(t, 24) ? String(parts(t.day)[2]) : '' })),
  };
}

/** Stretches of days on which nobody works, for the shading. */
export function daysOff(from: number, to: number, calendar: WorkCalendar): Tick[] {
  return runs(from, to, (d) => (calendar.isWorking(d) ? 1 : 0)).filter(
    (t) => !calendar.isWorking(t.day),
  );
}
