import {
  clockChanges,
  DAY,
  dayOf,
  MINUTE,
  monthLength,
  toInstant,
  toWall,
  weekday,
  weekStart,
  ymd,
} from './time';

describe('civil days', () => {
  it('counts days without any time zone', () => {
    expect(dayOf(1970, 1, 1)).toBe(0);
    expect(ymd(dayOf(2028, 2, 29))).toEqual({ y: 2028, m: 2, d: 29 });
    expect(weekday(dayOf(2026, 12, 30))).toBe(2);
    expect(weekday(dayOf(1969, 12, 29))).toBe(0);
    expect(weekStart(dayOf(2027, 1, 3))).toBe(dayOf(2026, 12, 28));
    expect(monthLength(2028 * 12 + 1)).toBe(29);
  });
});

describe('wall time and instants', () => {
  const NY = 'America/New_York';

  it('uses the offset that is valid on that date', () => {
    expect(toInstant(dayOf(2027, 1, 5), 600, NY)).toBe(Date.UTC(2027, 0, 5, 15));
    expect(toInstant(dayOf(2027, 7, 6), 600, NY)).toBe(Date.UTC(2027, 6, 6, 14));
  });

  it('moves a time that does not exist on by the gap', () => {
    // 02:30 on 14 March 2027 is skipped in New York.
    expect(toWall(toInstant(dayOf(2027, 3, 14), 150, NY), NY)).toEqual({
      day: dayOf(2027, 3, 14),
      min: 210,
    });
  });

  it('takes the first of two equal times', () => {
    // 01:30 on 7 November 2027 happens twice; the first one is still summer time (UTC-4).
    expect(toInstant(dayOf(2027, 11, 7), 90, NY)).toBe(Date.UTC(2027, 10, 7, 5, 30));
  });

  it('goes there and back in zones with odd offsets', () => {
    for (const zone of [
      'Asia/Kathmandu',
      'Australia/Lord_Howe',
      'Pacific/Apia',
      'Europe/Istanbul',
      'UTC',
    ])
      for (let day = dayOf(2026, 1, 1); day < dayOf(2028, 1, 1); day += 5)
        expect(toWall(toInstant(day, 12 * 60 + 7, zone), zone)).toEqual({ day, min: 727 });
  });

  it('finds clock changes to the minute', () => {
    const found = clockChanges(NY, dayOf(2027, 1, 1) * DAY, dayOf(2028, 1, 1) * DAY);
    expect(found.map((c) => [c.at, c.by])).toEqual([
      [Date.UTC(2027, 2, 14, 7), 60],
      [Date.UTC(2027, 10, 7, 6), -60],
    ]);
    expect(
      clockChanges('Europe/Istanbul', dayOf(2026, 1, 1) * DAY, dayOf(2028, 1, 1) * DAY),
    ).toEqual([]);
    expect(
      clockChanges('Australia/Lord_Howe', dayOf(2027, 1, 1) * DAY, dayOf(2028, 1, 1) * DAY).map(
        (c) => c.by,
      ),
    ).toEqual([-30, 30]);
    expect(MINUTE).toBe(60_000);
  });
});
