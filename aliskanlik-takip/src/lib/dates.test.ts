import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, diffDays, formatDay, isDayKey, msUntilMidnight, startOfWeek, toKey, weekday } from './dates';

describe('dates', () => {
  it('builds local day keys', () => {
    expect(toKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('validates real calendar dates', () => {
    expect(isDayKey('2028-02-29')).toBe(true);
    expect(isDayKey('2026-02-29')).toBe(false);
    expect(isDayKey('2026-13-01')).toBe(false);
    expect(isDayKey('26-1-1')).toBe(false);
  });

  it('adds days across months, years and DST changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // EU DST start
    expect(diffDays('2026-01-01', '2026-12-31')).toBe(364);
  });

  it('knows weekdays and the Monday of a week', () => {
    expect(weekday('2026-12-12')).toBe(6); // Saturday
    expect(startOfWeek('2026-12-12')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Sunday belongs to the week before
  });

  it('lists days inclusively', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(daysBetween('2026-01-02', '2026-01-01')).toEqual([]);
  });

  it('formats days and counts time to midnight', () => {
    expect(formatDay('2026-12-08')).toBe('Tue, Dec 8');
    expect(msUntilMidnight(new Date(2026, 11, 12, 23, 0))).toBe(3_600_000);
  });
});
