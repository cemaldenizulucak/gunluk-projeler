import { MonthBy, nthInMonth, Rule } from './rule';
import { weekday, ymd } from './time';

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]; // prettier-ignore
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth'];

const two = (n: number) => String(n).padStart(2, '0');

export const clock = (min: number) => `${two(Math.floor(min / 60) % 24)}:${two(min % 60)}`;
export const isoDay = (day: number) => {
  const { y, m, d } = ymd(day);
  return `${String(y).padStart(4, '0')}-${two(m)}-${two(d)}`;
};
export const shortWeekday = (day: number) => WEEKDAYS[weekday(day)].slice(0, 3);
/** Tue 5 Jan */
export const shortDay = (day: number) => {
  const { m, d } = ymd(day);
  return `${shortWeekday(day)} ${d} ${MONTHS[m - 1].slice(0, 3)}`;
};
/** 5 Jan 2027 */
export const dateWithYear = (day: number) => {
  const { y, m, d } = ymd(day);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};
/** Tuesday 5 January 2027 */
export const longDay = (day: number) => {
  const { y, m, d } = ymd(day);
  return `${WEEKDAYS[weekday(day)]} ${d} ${MONTHS[m - 1]} ${y}`;
};

/** "America/Argentina/Buenos_Aires" → "Buenos Aires" */
export const zoneCity = (zone: string) => (zone.split('/').pop() ?? zone).replaceAll('_', ' ');

export function duration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

export function monthByLabel(by: MonthBy, day: number): string {
  const name = WEEKDAYS[weekday(day)];
  if (by === 'date') return `on day ${ymd(day).d}`;
  if (by === 'lastday') return 'on the last day';
  if (by === 'lastweekday') return `on the last ${name}`;
  return `on the ${ORDINAL[nthInMonth(day)]} ${name}`;
}

const list = (words: string[]) =>
  words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** The rule as a sentence, e.g. "Every 2 weeks on Monday and Wednesday, until 3 Mar 2027". */
export function describeRule(rule: Rule, start: number): string {
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[rule.freq];
  let text = rule.every === 1 ? `Every ${unit}` : `Every ${rule.every} ${unit}s`;
  if (rule.freq === 'weekly') {
    if (rule.every === 1 && rule.days.join() === '0,1,2,3,4') text = 'Every weekday';
    else if (rule.days.length === 7) text += ' on all days';
    else text += ` on ${list(rule.days.map((d) => WEEKDAYS[d]))}`;
  } else if (rule.freq === 'monthly') {
    text += ` ${monthByLabel(rule.by, start)}`;
  } else if (rule.freq === 'yearly') {
    const { m, d } = ymd(start);
    text +=
      rule.by === 'date'
        ? ` on ${d} ${MONTHS[m - 1]}`
        : ` ${monthByLabel(rule.by, start)} of ${MONTHS[m - 1]}`;
  }
  if (rule.count !== null) text += `, ${rule.count === 1 ? 'once' : `${rule.count} times`}`;
  if (rule.until !== null) text += `, until ${dateWithYear(rule.until)}`;
  return text;
}

/** What a monthly or yearly rule leaves out, if anything. */
export function ruleGap(rule: Rule, start: number): string | null {
  const { m, d } = ymd(start);
  if (rule.by !== 'date') return null;
  if (rule.freq === 'monthly' && d > 28)
    return `Months without a day ${d} are skipped. Choose "on the last day" to have it every month.`;
  if (rule.freq === 'yearly' && m === 2 && d === 29) return 'Only leap years have this day.';
  return null;
}
