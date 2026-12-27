import { toDay, WorkCalendar } from './calendar';
import { route } from './route';
import { daysOff, header } from './timeline';
import { fileName, toCsv } from '../export';
import { emptyPlan } from './plan';
import { schedule } from './schedule';

const from = toDay('2026-12-28');
const to = toDay('2027-02-08');

describe('header', () => {
  it('covers the whole range without gaps at every scale', () => {
    for (const px of [2, 4, 7, 12, 30]) {
      const rows = header(from, to, px);
      for (const row of [rows.top, rows.bottom]) {
        let at = from;
        for (const t of row) {
          expect(t.day).toBe(at);
          at += t.span;
        }
        expect(at).toBe(to);
      }
    }
  });

  it('starts weeks on Monday and leaves out labels without room', () => {
    const { top, bottom } = header(from, to, 12);
    expect(bottom.map((t) => t.label)).toEqual(['28', '4', '11', '18', '25', '1']);
    expect(top.map((t) => t.label)).toEqual(['', 'Jan 2027', 'Feb 2027']);
  });

  it('shades weekends and days off as one block', () => {
    const holidays = [{ from: '2027-01-01', to: '2027-01-01', name: '' }];
    const c = new WorkCalendar([true, true, true, true, true, false, false], holidays);
    expect(daysOff(from, from + 14, c).map((t) => [t.day - from, t.span])).toEqual([
      [4, 3],
      [12, 2],
    ]);
  });
});

describe('route', () => {
  const box = (left: number, right: number, row: number) => ({ left, right, y: row * 36 + 18 });

  it('drops onto the next bar when there is room', () => {
    expect(route('FS', box(0, 50, 0), box(50, 90, 1), 9, 36)).toBe('M50 18H59V45');
    expect(route('FS', box(0, 50, 2), box(50, 90, 0), 9, 36)).toBe('M50 90H59V27');
  });

  it('changes over between the rows when the bars overlap', () => {
    expect(route('FS', box(0, 50, 0), box(20, 90, 2), 9, 36)).toBe('M50 18H59V36H11V90H20');
  });

  it('goes around the outside for the same ends', () => {
    expect(route('SS', box(30, 50, 0), box(40, 90, 1), 9, 36)).toBe('M30 18H21V54H40');
    expect(route('FF', box(30, 50, 0), box(40, 90, 1), 9, 36)).toBe('M50 18H99V54H90');
  });
});

describe('files', () => {
  it('writes a table that is safe to open in a spreadsheet', () => {
    const base = { phase: 'Say "hi"', days: 2, notBefore: null, progress: 50 };
    const plan = {
      ...emptyPlan('2027-01-04'),
      tasks: [
        { ...base, id: 'a', name: '=1+1' },
        { ...base, id: 'b', name: 'Cut, glue' },
      ],
      links: [{ from: 'a', to: 'b', type: 'SS' as const, lag: 1 }],
    };
    const lines = toCsv(plan, schedule(plan)).split('\r\n');
    expect(lines[1]).toBe('"Say ""hi""",\'=1+1,2,2027-01-04,2027-01-05,0,yes,50,');
    expect(lines[2]).toContain('"Cut, glue",2,2027-01-05,2027-01-06,0,yes,50,\'=1+1 (SS+1)');
  });

  it('makes a plain file name', () => {
    expect(fileName('Opening a second café!')).toBe('opening-a-second-cafe');
    expect(fileName('计划')).toBe('plan');
  });
});
