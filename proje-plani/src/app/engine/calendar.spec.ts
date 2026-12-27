import { isIso, toDay, toIso, weekday, WorkCalendar } from './calendar';

const WEEK = [true, true, true, true, true, false, false];
const day = toDay;

describe('dates', () => {
  it('converts both ways', () => {
    expect(day('1970-01-05')).toBe(4);
    expect(toIso(day('2028-02-29'))).toBe('2028-02-29');
    expect(weekday(day('2026-12-27'))).toBe(6);
  });

  it('knows real dates from impossible ones', () => {
    expect(isIso('2026-12-27')).toBe(true);
    for (const bad of [
      '2026-02-30',
      '2027-02-29',
      '27.12.2026',
      '',
      null,
      '1969-12-31',
      '9999-01-01',
    ])
      expect(isIso(bad)).toBe(false);
  });
});

describe('WorkCalendar', () => {
  const plain = new WorkCalendar(WEEK);

  it('skips the weekend', () => {
    const friday = plain.indexOf(day('2027-01-08'));
    expect(toIso(plain.dayAt(friday + 1))).toBe('2027-01-11');
  });

  it('gives a day off the index of the next working day', () => {
    const monday = plain.indexOf(day('2027-01-11'));
    expect(plain.indexOf(day('2027-01-09'))).toBe(monday);
    expect(plain.indexOf(day('2027-01-10'))).toBe(monday);
  });

  it('skips holidays, also when they touch a weekend or overlap', () => {
    const c = new WorkCalendar(WEEK, [
      { from: '2027-01-08', to: '2027-01-12', name: '' },
      { from: '2027-01-11', to: '2027-01-13', name: '' },
    ]);
    expect(toIso(c.dayAt(c.indexOf(day('2027-01-07')) + 1))).toBe('2027-01-14');
    expect(c.isWorking(day('2027-01-12'))).toBe(false);
    expect(c.isWorking(day('2027-01-14'))).toBe(true);
  });

  it('refuses a week without working days', () => {
    expect(() => new WorkCalendar(Array(7).fill(false))).toThrow();
  });

  it('matches counting day by day, for many weeks and holidays', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 60; round++) {
      const week = WEEK.map(() => random(3) > 0);
      if (!week.some(Boolean)) week[2] = true;
      const from = day('2026-06-01') + random(200);
      const holidays = Array.from({ length: random(5) }, () => {
        const start = from + random(90);
        return { from: toIso(start), to: toIso(start + random(12)), name: '' };
      });
      const c = new WorkCalendar(week, holidays);
      let index = c.indexOf(from);
      for (let d = from; d < from + 120; d++) {
        const iso = toIso(d);
        const works = week[weekday(d)] && !holidays.some((h) => h.from <= iso && iso <= h.to);
        expect(c.isWorking(d)).toBe(works);
        expect(c.indexOf(d)).toBe(index);
        if (works) expect(c.dayAt(index++)).toBe(d);
      }
    }
  });
});
