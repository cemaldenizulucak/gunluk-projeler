import { allOccurrences, applyEdit, CalEvent, Fields, fieldsAt, removeAt, single } from './events';
import { fold, fromIcs, toIcs } from './ics';
import { newRule } from './rule';
import { sampleEvents } from './sample';
import { DAY, dayOf, ymd } from './time';

const TR = 'Europe/Istanbul';
const file = (...lines: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR'].join('\r\n');
const vevent = (...lines: string[]) => [
  'BEGIN:VEVENT',
  'UID:u1',
  'SUMMARY:Call',
  ...lines,
  'END:VEVENT',
];
const read = (...lines: string[]) => fromIcs(file(...lines), TR, 'work');
const show = (events: CalEvent[], from: number, to: number) =>
  allOccurrences(events, from, to, TR).map(
    (o) => `${ymd(o.fromDay).m}/${ymd(o.fromDay).d} ${o.startMin} ${o.endMin}`,
  );

describe('export', () => {
  it('comes back the same, exceptions included', () => {
    const events = sampleEvents(dayOf(2026, 12, 30), TR);
    const text = toIcs(events, 0, (c) => c);
    const back = fromIcs(text, TR, '?', (name) => name);
    expect(back.notes).toEqual([]);
    const plain = (list: CalEvent[]) =>
      allOccurrences(list, dayOf(2026, 11, 1), dayOf(2028, 1, 1), TR).map((o) => [
        o.title,
        o.cal,
        o.start,
        o.end,
        o.allDay,
        o.zone,
        o.isMoved,
        o.place,
        o.notes,
      ]);
    expect(plain(back.events)).toEqual(plain(events));
  });

  it('keeps an end date to the right day in other zones', () => {
    const start = dayOf(2027, 1, 4);
    const f: Fields = {
      title: 'A; b, c\\d\nline',
      cal: 'work',
      allDay: false,
      day: start,
      min: 1380,
      len: 30,
      zone: 'America/Los_Angeles',
      place: '',
      notes: '',
    };
    const e = single('x', f, { ...newRule('daily', start), until: start + 3 });
    const text = toIcs([e], 0, () => 'Work');
    expect(text).toContain('UNTIL=20270108T075900Z');
    expect(fromIcs(text, TR, 'work').events).toEqual([e]);
  });

  it('describes the clock changes of each zone', () => {
    const f = { ...sampleEvents(dayOf(2027, 1, 1), TR).find((e) => e.id === 'sample-ny')! };
    const text = toIcs([f], 0, () => 'x');
    expect(text).toContain(
      [
        'BEGIN:DAYLIGHT',
        'DTSTART:20270314T020000',
        'TZOFFSETFROM:-0500',
        'TZOFFSETTO:-0400',
        'END:DAYLIGHT',
      ].join('\r\n'),
    );
  });

  it('folds long lines by bytes without cutting a letter', () => {
    const line = `SUMMARY:${'ğüşı€😀'.repeat(20)}`;
    const folded = fold(line);
    for (const part of folded.split('\r\n'))
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
  });
});

describe('import', () => {
  it('reads what other calendars write', () => {
    const { events, notes } = read(
      ...vevent('DTSTART;TZID=Eastern Standard Time:20270104T100000', 'DURATION:PT1H30M', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;WKST=SU;COUNT=5',
        'EXDATE;TZID=Eastern Standard Time:20270106T100000', 'BEGIN:VALARM', 'DESCRIPTION:Reminder', 'END:VALARM', 'DESCRIPTION:one\\, two\\nthr', ' ee'),
      ...vevent('RECURRENCE-ID:20270111T150000Z', 'DTSTART:20270111T200000Z', 'DTEND:20270111T203000Z'),
    ); // prettier-ignore
    expect(notes).toEqual([]);
    expect(events).toHaveLength(1);
    expect(events[0].notes).toBe('one, two\nthree');
    expect(show(events, dayOf(2027, 1, 1), dayOf(2027, 3, 1))).toEqual([
      '1/4 1080 1170',
      '1/11 1380 1410',
      '1/13 1080 1170',
      '1/18 1080 1170',
    ]);
  });

  it('turns "every day, Monday to Friday" into a weekly rule', () => {
    const { events } = read(
      ...vevent('DTSTART:20270104T090000', 'RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR'),
    );
    expect(events[0].rule).toMatchObject({ freq: 'weekly', days: [0, 1, 2, 3, 4] });
  });

  it('says what it could not keep', () => {
    const { events, notes } = read(
      ...vevent(
        'DTSTART;TZID=Mars/Base:20270104T090000',
        'RRULE:FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=1',
      ),
      ...vevent('DTSTART:20271350T090000').map((l) => (l === 'UID:u1' ? 'UID:u2' : l)),
    );
    expect(events).toHaveLength(1);
    expect(events[0].rule).toBeNull();
    expect(notes.join('\n')).toMatch(/Mars\/Base[\s\S]*BYSETPOS=1[\s\S]*does not exist/);
  });

  it('stops before the end time, as the limit is an instant', () => {
    const { events } = read(
      ...vevent(
        'DTSTART;TZID=Europe/Berlin:20270104T100000',
        'RRULE:FREQ=DAILY;UNTIL=20270106T085959Z',
      ),
    );
    expect(show(events, dayOf(2027, 1, 1), dayOf(2027, 2, 1))).toHaveLength(2);
  });

  it('refuses other files', () => {
    expect(() => fromIcs('{"a":1}', TR, 'work')).toThrow('not a calendar file');
  });
});

it('exports a split series as two that do not overlap', () => {
  const [ny] = sampleEvents(dayOf(2027, 1, 1), TR).filter((e) => e.id === 'sample-ny');
  const key = ny.day + 28;
  const cut = applyEdit(removeAt([ny], ny.id, ny.day + 7, 'one'), {
    id: ny.id,
    key,
    fields: { ...fieldsAt(ny, key), min: 660 },
    rule: ny.rule,
    scope: 'later',
    tailId: 't',
  });
  const back = fromIcs(
    toIcs(cut, DAY, () => 'x'),
    TR,
    'work',
  ).events;
  expect(show(back, ny.day, ny.day + 60)).toEqual(show(cut, ny.day, ny.day + 60));
  expect(new Set(back.map((e) => e.id)).size).toBe(2);
});
