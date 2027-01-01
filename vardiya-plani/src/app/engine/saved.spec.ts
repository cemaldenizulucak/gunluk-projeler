import { emptyRoster, readRoster, toCsv } from './saved';
import { sampleRoster } from './sample';
import { person, roster, WEEK } from './testing';
import { clock, parseClock, weekLabel } from './time';

describe('saved data', () => {
  it('comes back as it was', () => {
    const r = sampleRoster(WEEK);
    expect(readRoster(JSON.stringify(r))).toEqual(JSON.parse(JSON.stringify(r)));
    expect(readRoster(JSON.stringify(emptyRoster(r)))?.people).toEqual([]);
  });
  it('is refused when it is broken', () => {
    const r = roster();
    expect(readRoster(null)).toBeNull();
    expect(readRoster('{oops')).toBeNull();
    expect(readRoster('[]')).toBeNull();
    expect(readRoster(JSON.stringify({ ...r, people: [{ id: 'x' }] }))).toBeNull();
    const long = { ...r.shifts[0], end: 99999 };
    expect(readRoster(JSON.stringify({ ...r, shifts: [long] }))).toBeNull();
  });
  it('is written as a table for spreadsheets', () => {
    const r = roster({
      people: [person('Ann'), person('=1+1, "x"')],
      weeks: { [WEEK]: { assign: { [`${WEEK}/early/A/0`]: 'ann' }, locked: [] } },
    });
    const lines = toCsv(r, WEEK).split('\r\n');
    expect(lines[0]).toMatch(/^,Mon 2027-01-04,Tue 2027-01-05/);
    expect(lines[1]).toBe('Ann,Early 07:00-15:00 A,,,,,,');
    expect(lines[2].startsWith(`"'=1+1, ""x"""`)).toBe(true);
  });
});

describe('time', () => {
  it('writes weeks and hours', () => {
    expect(weekLabel(WEEK)).toBe('4 – 10 Jan 2027');
    expect(weekLabel(WEEK - 7)).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(clock(31 * 60)).toBe('07:00');
    expect(parseClock('23:59')).toBe(1439);
    expect(parseClock('24:00')).toBeNull();
  });
});
