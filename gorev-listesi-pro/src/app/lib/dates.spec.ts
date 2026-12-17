import { addDays, daysBetween, dueState, formatDue, parseIsoDate, toIsoDate } from './dates';

describe('dates', () => {
  it('formats local dates without a UTC shift', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('rejects impossible dates', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2026-2-3')).toBeNull();
    expect(parseIsoDate('2028-02-29')).not.toBeNull();
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-17', '2027-01-01')).toBe(15);
  });

  it('classifies due dates', () => {
    const today = '2026-12-17';
    expect(dueState(null, today)).toBe('none');
    expect(dueState('2026-12-16', today)).toBe('overdue');
    expect(dueState(today, today)).toBe('today');
    expect(dueState('2026-12-24', today)).toBe('soon');
    expect(dueState('2026-12-25', today)).toBe('later');
  });

  it('writes short human labels', () => {
    const today = '2026-12-17'; // Thursday
    expect(formatDue(today, today)).toBe('Today');
    expect(formatDue('2026-12-18', today)).toBe('Tomorrow');
    expect(formatDue('2026-12-16', today)).toBe('Yesterday');
    expect(formatDue('2026-12-14', today)).toBe('3 days overdue');
    expect(formatDue('2026-12-21', today)).toBe('Mon');
    expect(formatDue('2026-12-31', today)).toBe('Thu, Dec 31');
    expect(formatDue('2027-01-05', today)).toBe('Tue, Jan 5, 2027');
  });
});
