/** Days are whole numbers since 1 January 1970, minutes count from the same moment. No time zone. */
export const DAY = 1440;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

export const today = (now = new Date()) =>
  Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
/** 0 is Monday. */
export const weekday = (day: number) => (((day + 3) % 7) + 7) % 7;
export const monday = (day: number) => day - weekday(day);

const date = (day: number) => new Date(day * 86_400_000);
export const dayOfMonth = (day: number) => date(day).getUTCDate();
export const shortDay = (day: number) =>
  `${WEEKDAYS[weekday(day)]} ${dayOfMonth(day)} ${MONTHS[date(day).getUTCMonth()]}`;
export const isoDay = (day: number) => date(day).toISOString().slice(0, 10);

export function weekLabel(start: number): string {
  const [a, b] = [date(start), date(start + 6)];
  const month = (d: Date) => MONTHS[d.getUTCMonth()];
  const year = (d: Date) => d.getUTCFullYear();
  const from =
    year(a) !== year(b)
      ? `${a.getUTCDate()} ${month(a)} ${year(a)}`
      : month(a) !== month(b)
        ? `${a.getUTCDate()} ${month(a)}`
        : `${a.getUTCDate()}`;
  return `${from} – ${b.getUTCDate()} ${month(b)} ${year(b)}`;
}

/** Minutes after midnight as 07:00. Hours past 24 wrap around. */
export const clock = (minutes: number) => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export function parseClock(text: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
/** 450 → "7.5". */
export const hours = (minutes: number) => String(Math.round(minutes / 6) / 10);
