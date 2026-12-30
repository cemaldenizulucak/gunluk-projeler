import {
  allOccurrences, applyEdit, CalEvent, clashes, Edit, Fields, fieldsAt, nextTimeShift, occurrences,
  removeAt, restoreAt, Scope, seriesDates, single,
} from './events'; // prettier-ignore
import { newRule, Rule } from './rule';
import { dayOf, weekday, ymd } from './time';

const TR = 'Europe/Istanbul';
const monday = dayOf(2027, 1, 4);
const fields = (more: Partial<Fields> = {}): Fields => ({
  title: 'Sync', cal: 'work', allDay: false, day: monday, min: 600, len: 60, zone: TR, place: '', notes: '', ...more,
}); // prettier-ignore
const weekly = (days: number[], more: Partial<Rule> = {}): Rule => ({
  ...newRule('weekly', monday),
  days,
  ...more,
});

const list = (events: CalEvent[], from = monday, to = monday + 27) =>
  allOccurrences(events, from, to, TR).map(
    (o) => `${ymd(o.fromDay).m}/${ymd(o.fromDay).d} ${o.startMin / 60} ${o.title}`,
  );

function edit(
  e: CalEvent,
  key: number,
  patch: Partial<Fields>,
  scope: Scope,
  rule: Rule | null = e.rule,
) {
  const change: Edit = {
    id: e.id,
    key,
    fields: { ...fieldsAt(e, key), ...patch },
    rule,
    scope,
    tailId: 'tail',
  };
  return applyEdit([e], change);
}

describe('editing one date', () => {
  const series = single('s', fields(), weekly([0]));

  it('changes only that date and can be put back', () => {
    const changed = edit(series, monday + 7, { day: monday + 8, min: 660 }, 'one');
    expect(list(changed)).toEqual(['1/4 10 Sync', '1/12 11 Sync', '1/18 10 Sync', '1/25 10 Sync']);
    expect(list(restoreAt(changed, 's', monday + 7))).toEqual(list([series]));
    // Moving it back by hand leaves no exception behind.
    expect(edit(changed[0], monday + 7, { day: monday + 7, min: 600 }, 'one')).toEqual([series]);
  });

  it('shows a date that was moved far away from its week', () => {
    const changed = edit(series, monday + 7, { day: monday + 100 }, 'one');
    expect(list(changed, monday + 99, monday + 101)).toEqual(['4/14 10 Sync']);
  });

  it('removes a date, and the series with its last one', () => {
    expect(list(removeAt([series], 's', monday + 7, 'one'))).toEqual([
      '1/4 10 Sync',
      '1/18 10 Sync',
      '1/25 10 Sync',
    ]);
    const twice = single('s', fields(), weekly([0], { count: 2 }));
    expect(removeAt(removeAt([twice], 's', monday, 'one'), 's', monday + 7, 'one')).toEqual([]);
  });
});

describe('editing this and later dates', () => {
  it('splits the series and shares out the count', () => {
    const series = single('s', fields(), weekly([0], { count: 4 }));
    const changed = edit(series, monday + 14, { min: 720, title: 'Late' }, 'later');
    expect(changed.map((e) => [e.id, e.rule?.count])).toEqual([
      ['s', null],
      ['tail', 2],
    ]);
    expect(list(changed, monday, monday + 90)).toEqual([
      '1/4 10 Sync',
      '1/11 10 Sync',
      '1/18 12 Late',
      '1/25 12 Late',
    ]);
  });

  it('is the same as "all" on the first date', () => {
    const series = single('s', fields(), weekly([0]));
    expect(edit(series, monday, { min: 0 }, 'later')).toEqual(
      edit(series, monday, { min: 0 }, 'all'),
    );
  });

  it('keeps exceptions on their side of the cut', () => {
    let e = single('s', fields(), weekly([0]));
    e = removeAt([e], 's', monday + 7, 'one')[0];
    e = removeAt([e], 's', monday + 21, 'one')[0];
    expect(list(edit(e, monday + 14, { title: 'B' }, 'later'))).toEqual([
      '1/4 10 Sync',
      '1/18 10 B',
    ]);
  });

  it('ends a series', () => {
    const series = single('s', fields(), weekly([0]));
    expect(list(removeAt([series], 's', monday + 14, 'later'), monday, monday + 400)).toHaveLength(
      2,
    );
    expect(removeAt([series], 's', monday, 'later')).toEqual([]);
  });
});

describe('editing all dates', () => {
  it('moves only the weekday that was dragged', () => {
    const series = single('s', fields(), weekly([0, 2]));
    // Second Wednesday to Thursday: Mondays stay.
    expect(
      list(edit(series, monday + 9, { day: monday + 10 }, 'all'), monday, monday + 13),
    ).toEqual(['1/4 10 Sync', '1/7 10 Sync', '1/11 10 Sync', '1/14 10 Sync']);
  });

  it('moves the whole pattern a week when one weekday is dragged a week', () => {
    const series = single('s', fields(), weekly([0], { every: 2 }));
    expect(list(edit(series, monday + 14, { day: monday + 21 }, 'all'))).toEqual([
      '1/11 10 Sync',
      '1/25 10 Sync',
    ]);
  });

  it('keeps the number of dates of a series with an end', () => {
    const series = single('s', fields(), weekly([0, 4], { until: monday + 17 }));
    const [changed] = edit(series, monday, { day: monday + 2 }, 'all');
    expect(list([changed], monday, monday + 60)).toHaveLength(
      list([series], monday, monday + 60).length,
    );
  });

  it('takes exceptions along', () => {
    let e = single('s', fields(), weekly([0]));
    e = removeAt([e], 's', monday + 7, 'one')[0];
    e = edit(e, monday + 14, { min: 900 }, 'one')[0];
    const changed = edit(e, monday, { day: monday + 1, title: 'New' }, 'all');
    // The changed date keeps its own day and hour but gets the new title.
    expect(list(changed)).toEqual(['1/5 10 New', '1/18 15 New', '1/26 10 New']);
  });

  it('does not spread the hour of a changed date when only the title is edited', () => {
    let e = single('s', fields(), weekly([0]));
    e = edit(e, monday + 7, { min: 900 }, 'one')[0];
    expect(list(edit(e, monday + 7, { title: 'X' }, 'all'))).toEqual([
      '1/4 10 X',
      '1/11 15 X',
      '1/18 10 X',
      '1/25 10 X',
    ]);
  });

  it('moves a monthly weekday rule', () => {
    const second = dayOf(2027, 1, 12);
    const e = single('s', fields({ day: second }), { ...newRule('monthly', second), by: 'nth' });
    // Second Tuesday → third Wednesday, seen from March.
    const changed = edit(e, dayOf(2027, 3, 9), { day: dayOf(2027, 3, 17) }, 'all');
    expect(list(changed, monday, dayOf(2027, 4, 30))).toEqual([
      '1/20 10 Sync',
      '2/17 10 Sync',
      '3/17 10 Sync',
      '4/21 10 Sync',
    ]);
  });

  it('starts a new kind of rule in step with the date on screen', () => {
    const e = single('s', fields(), weekly([0]));
    const key = monday + 63; // 8 March
    const changed = edit(e, key, {}, 'all', { ...newRule('monthly', key), every: 2 });
    expect(list(changed, monday, dayOf(2027, 5, 30))).toEqual([
      '1/8 10 Sync',
      '3/8 10 Sync',
      '5/8 10 Sync',
    ]);
  });

  it('always keeps the edited date, on random edits', () => {
    let seed = 3;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 500; i++) {
      const start = monday + r(60);
      const freq = (['daily', 'weekly', 'monthly', 'yearly'] as const)[i % 4];
      const rule: Rule = {
        ...newRule(freq, start),
        every: 1 + r(3),
        days: freq === 'weekly' ? [...new Set([weekday(start), r(7)])].sort() : [],
      };
      const e = single('s', fields({ day: start }), rule);
      const keys = seriesDates(e, start, 8, TR).map((d) => d.key);
      const key = keys[r(keys.length)];
      const to = Math.max(start, key + r(21) - 10);
      const scope: Scope = (['one', 'later', 'all'] as const)[r(3)];
      const changed = edit(e, key, { day: to, min: 777 }, scope);
      const hits = allOccurrences(changed, to, to, TR).filter((o) => o.startMin === 777);
      expect(
        hits,
        `${i} ${scope} ${JSON.stringify(rule)} ${key - start}→${to - start}`,
      ).toHaveLength(1);
      if (scope !== 'all' && to > key) {
        const before = (list_: CalEvent[]) =>
          allOccurrences(list_, start - 5, key - 1, TR).map((o) => o.start);
        expect(before(changed)).toEqual(before([e]));
      }
    }
  });
});

describe('time zones', () => {
  const ny = single('ny', fields({ zone: 'America/New_York', day: monday }), weekly([0]));

  it('keeps the hour where the event lives, not where it is shown', () => {
    expect(
      occurrences(ny, dayOf(2027, 3, 8), dayOf(2027, 3, 15), TR).map((o) => o.startMin / 60),
    ).toEqual([18, 17]);
    expect(nextTimeShift(ny, monday, TR)).toEqual({
      day: dayOf(2027, 3, 15),
      from: 1080,
      to: 1020,
    });
    expect(nextTimeShift(ny, monday, 'America/New_York')).toBeNull();
  });

  it('finds a date that lands on another day in this zone', () => {
    const late = single('l', fields({ zone: 'America/Los_Angeles', min: 1200 }), weekly([0]));
    expect(occurrences(late, monday + 1, monday + 1, 'Asia/Tokyo')).toHaveLength(1);
    expect(occurrences(late, monday, monday, 'Asia/Tokyo')).toHaveLength(0);
  });

  it('leaves all-day events on their day everywhere', () => {
    const e = single('a', fields({ allDay: true, min: 0, len: 2880 }));
    for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago'])
      expect(occurrences(e, monday - 3, monday + 5, zone).map((o) => [o.fromDay, o.toDay])).toEqual(
        [[monday, monday + 1]],
      );
  });

  it('ends at 24:00 instead of on the next day', () => {
    const [o] = occurrences(single('m', fields({ min: 1380 })), monday, monday + 1, TR);
    expect([o.toDay, o.endMin]).toEqual([monday, 1440]);
  });
});

it('finds clashes but ignores events that only touch', () => {
  const day = allOccurrences(
    [
      single('a', fields()),
      single('b', fields({ min: 630 })),
      single('c', fields({ min: 660 })),
      single('d', fields({ allDay: true })),
    ],
    monday,
    monday,
    TR,
  );
  const a = day.find((o) => o.eventId === 'a')!;
  expect(clashes(a, day).map((o) => o.eventId)).toEqual(['b']);
});
