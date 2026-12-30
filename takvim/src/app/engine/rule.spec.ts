import { describeRule, ruleGap } from './format';
import {
  expandRule,
  Freq,
  isLastDay,
  isLastWeekday,
  MonthBy,
  newRule,
  nthInMonth,
  Rule,
  startThrough,
} from './rule';
import { dayOf, monthOf, weekday, weekStart, ymd } from './time';

const rule = (freq: Freq, day: number, more: Partial<Rule> = {}): Rule => ({
  ...newRule(freq, day),
  ...more,
});
const dates = (days: number[]) => days.map((d) => `${ymd(d).m}/${ymd(d).d}`).join(' ');

/** The same question answered the slow way: look at every single day and ask whether it fits. */
function slow(r: Rule, start: number, to: number): number[] {
  const s = ymd(start);
  const out: number[] = [];
  for (let day = start; day <= to; day++) {
    const { y, m, d } = ymd(day);
    const place =
      r.by === 'date' ? d === s.d
      : r.by === 'lastday' ? isLastDay(day)
      : weekday(day) === weekday(start) && (r.by === 'nth' ? nthInMonth(day) === nthInMonth(start) : isLastWeekday(day)); // prettier-ignore
    const fits = {
      daily: (day - start) % r.every === 0,
      weekly:
        r.days.includes(weekday(day)) && ((weekStart(day) - weekStart(start)) / 7) % r.every === 0,
      monthly: place && (monthOf(day) - monthOf(start)) % r.every === 0,
      yearly: place && m === s.m && (y - s.y) % r.every === 0,
    }[r.freq];
    if (fits && (r.until === null || day <= r.until) && (r.count === null || out.length < r.count))
      out.push(day);
  }
  return out;
}

function random(seed: number) {
  return (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
}

describe('expandRule', () => {
  it('repeats on several weekdays every second week', () => {
    const start = dayOf(2027, 1, 6); // Wednesday
    expect(
      dates(
        expandRule(
          rule('weekly', start, { days: [0, 2], every: 2, count: 5 }),
          start,
          start,
          Infinity,
        ),
      ),
    ).toBe('1/6 1/18 1/20 2/1 2/3');
  });

  it('skips months that are too short, but not with "last day"', () => {
    const start = dayOf(2027, 1, 31);
    expect(dates(expandRule(rule('monthly', start), start, start, dayOf(2027, 6, 30)))).toBe(
      '1/31 3/31 5/31',
    );
    expect(
      dates(expandRule(rule('monthly', start, { by: 'lastday' }), start, start, dayOf(2027, 5, 1))),
    ).toBe('1/31 2/28 3/31 4/30');
  });

  it('knows leap years and the last Friday', () => {
    const leap = dayOf(2028, 2, 29);
    expect(
      expandRule(rule('yearly', leap), leap, leap, dayOf(2037, 1, 1)).map((d) => ymd(d).y),
    ).toEqual([2028, 2032, 2036]);
    const friday = dayOf(2027, 1, 29);
    expect(
      dates(
        expandRule(
          rule('monthly', friday, { by: 'lastweekday' }),
          friday,
          friday,
          dayOf(2027, 4, 30),
        ),
      ),
    ).toBe('1/29 2/26 3/26 4/30');
  });

  it('gives the same dates as checking every day, on 400 random rules', () => {
    const r = random(7);
    const freqs: Freq[] = ['daily', 'weekly', 'monthly', 'yearly'];
    for (let i = 0; i < 400; i++) {
      const start = dayOf(2024, 1, 1) + r(1500);
      const freq = freqs[i % 4];
      const fits: MonthBy[] = [
        'date',
        ...(nthInMonth(start) < 5 ? ['nth' as const] : []),
        ...(isLastDay(start) ? ['lastday' as const] : []),
        ...(isLastWeekday(start) ? ['lastweekday' as const] : []),
      ];
      const test = rule(freq, start, {
        every: 1 + r(4),
        days: freq === 'weekly' ? [...new Set([weekday(start), r(7), r(7)])].sort() : [],
        by: fits[r(fits.length)],
        count: r(3) === 0 ? 1 + r(20) : null,
        until: r(3) === 0 ? start + r(900) : null,
      });
      const to = start + 1200;
      const all = slow(test, start, to);
      expect(expandRule(test, start, start, to), JSON.stringify(test)).toEqual(all);
      // A window in the middle must not depend on where the reading starts.
      const from = start + r(1000);
      expect(expandRule(test, start, from, from + 90)).toEqual(
        all.filter((d) => d >= from && d <= from + 90),
      );
    }
  });
});

describe('startThrough', () => {
  it('finds the earliest date of a pattern without leaving its rhythm', () => {
    const through = dayOf(2027, 3, 9);
    expect(startThrough(rule('weekly', through, { every: 2 }), through, dayOf(2027, 1, 1))).toBe(
      dayOf(2027, 1, 12),
    );
    expect(startThrough(rule('monthly', through, { every: 2 }), through, dayOf(2026, 12, 1))).toBe(
      dayOf(2027, 1, 9),
    );
  });
});

describe('describeRule', () => {
  const day = dayOf(2027, 1, 29);
  it.each([
    [rule('weekly', day, { days: [0, 1, 2, 3, 4] }), 'Every weekday'],
    [
      rule('weekly', day, { days: [0, 2, 4], every: 2, count: 6 }),
      'Every 2 weeks on Monday, Wednesday and Friday, 6 times',
    ],
    [
      rule('monthly', day, { by: 'lastweekday', until: dayOf(2027, 6, 1) }),
      'Every month on the last Friday, until 1 Jun 2027',
    ],
    [rule('yearly', day), 'Every year on 29 January'],
    [rule('daily', day, { every: 3 }), 'Every 3 days'],
  ])('%#', (r, text) => expect(describeRule(r, day)).toBe(text));

  it('warns about dates that will be missing', () => {
    expect(ruleGap(rule('monthly', day), day)).toContain('day 29');
    expect(ruleGap(rule('monthly', day, { by: 'lastweekday' }), day)).toBeNull();
  });
});
