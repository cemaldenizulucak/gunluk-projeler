import { toDay, toIso } from './calendar';
import { emptyPlan, findPath, LINK_TYPES, type Link, type LinkType, type Plan } from './plan';
import { samplePlan } from './sample';
import {
  finishTaskOn,
  inOrder,
  isTight,
  latestBaselineDay,
  moves,
  moveTaskTo,
  schedule,
  takeBaseline,
  workingDaysBetween,
} from './schedule';

/** "a3 b0" and "a>b a>c:SS+2", starting on Monday 4 January 2027. */
function make(tasks: string, links = '', more: Partial<Plan> = {}): Plan {
  return {
    ...emptyPlan('2027-01-04'),
    tasks: tasks.split(' ').map((t) => ({
      id: t[0],
      name: t[0].toUpperCase(),
      phase: '',
      days: Number(t.slice(1)),
      notBefore: null,
      progress: 0,
    })),
    links: links
      .split(' ')
      .filter(Boolean)
      .map((l) => ({
        from: l[0],
        to: l[2],
        type: (l.slice(4, 6) || 'FS') as LinkType,
        lag: Number(l.slice(6)),
      })),
    ...more,
  };
}
const dates = (plan: Plan, id: string) => {
  const s = schedule(plan).slots.get(id)!;
  return `${toIso(s.startDay)} ${toIso(s.finishDay)}`;
};
const slack = (plan: Plan) =>
  Object.fromEntries([...schedule(plan).slots].map(([id, s]) => [id, s.slack]));

describe('dates', () => {
  it('counts working days across a weekend and a holiday', () => {
    expect(dates(make('a7'), 'a')).toBe('2027-01-04 2027-01-12');
    const holidays = [{ from: '2027-01-06', to: '2027-01-06', name: '' }];
    expect(dates(make('a7', '', { holidays }), 'a')).toBe('2027-01-04 2027-01-13');
  });

  it.each([
    ['a>b', '2027-01-07 2027-01-08'],
    ['a>b:FS+2', '2027-01-11 2027-01-12'],
    ['a>b:FS-1', '2027-01-06 2027-01-07'],
    ['a>b:SS+1', '2027-01-05 2027-01-06'],
    ['a>b:FF+1', '2027-01-06 2027-01-07'],
    ['a>b:SF+4', '2027-01-06 2027-01-07'],
  ])('applies %s', (links, expected) => {
    expect(dates(make('a3 b2', links), 'b')).toBe(expected);
  });

  it('never starts a task before the project', () => {
    expect(dates(make('a1 b5', 'a>b:FF'), 'b')).toBe('2027-01-04 2027-01-08');
  });

  it('puts a milestone at the end of the day that completes it', () => {
    const plan = make('a5 m0 b1', 'a>m m>b');
    expect(dates(plan, 'm')).toBe('2027-01-08 2027-01-08');
    expect(dates(plan, 'b')).toBe('2027-01-11 2027-01-11');
  });

  it('respects "not before", for tasks and milestones', () => {
    const plan = make('a2 m0');
    plan.tasks.forEach((t) => (t.notBefore = '2027-01-13'));
    expect(dates(plan, 'a')).toBe('2027-01-13 2027-01-14');
    expect(dates(plan, 'm')).toBe('2027-01-13 2027-01-13');
  });

  it('handles an empty plan', () => {
    const s = schedule(emptyPlan('2027-01-09'));
    expect([toIso(s.startDay), toIso(s.finishDay), s.critical]).toEqual([
      '2027-01-11',
      '2027-01-11',
      0,
    ]);
  });
});

describe('critical path', () => {
  it('finds the slack of every task', () => {
    const plan = make('a2 b5 c1 d2 e1', 'a>b a>c c>e b>d e>d');
    expect(slack(plan)).toEqual({ a: 0, b: 0, c: 3, d: 0, e: 3 });
    const { slots, critical } = schedule(plan);
    expect(critical).toBe(3);
    expect(slots.get('c')!.freeSlack).toBe(0);
    expect(slots.get('e')!.freeSlack).toBe(3);
  });

  it('says what holds a task', () => {
    const plan = make('a2 b2 c4 d1', 'a>c b>c c>d');
    const { slots } = schedule(plan);
    expect(slots.get('c')!.drivers.map((d) => d.kind)).toEqual(['link', 'link']);
    expect(slots.get('a')!.drivers).toEqual([{ kind: 'start' }]);
    plan.tasks[3].notBefore = '2027-03-01';
    const held = schedule(plan);
    expect(held.slots.get('d')!.drivers).toEqual([{ kind: 'date', date: '2027-03-01' }]);
    expect(isTight(held, plan.links[2])).toBe(false);
  });

  it('refuses a loop instead of running forever', () => {
    expect(() => inOrder(make('a1 b1', 'a>b b>a'))).toThrow('loop');
  });
});

describe('random plans', () => {
  let seed = 2027;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const randomPlan = (): Plan => {
    const n = 3 + random(9);
    const plan = make(
      Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i) + random(7)).join(' '),
    );
    for (let i = 0; i < n * 2; i++) {
      const from = plan.tasks[random(n)].id;
      const to = plan.tasks[random(n)].id;
      if (findPath(plan.links, to, from) || findPath(plan.links, from, to)?.length === 2) continue;
      plan.links.push({ from, to, type: LINK_TYPES[random(4)], lag: random(7) - 2 });
    }
    if (random(2)) plan.tasks[random(n)].notBefore = toIso(toDay('2027-01-04') + random(30));
    return plan;
  };

  it('agrees with a slow, simple calculation', () => {
    for (let round = 0; round < 300; round++) {
      const plan = randomPlan();
      const { slots, start, calendar } = schedule(plan);
      const at = new Map(plan.tasks.map((t) => [t.id, start]));
      const days = new Map(plan.tasks.map((t) => [t.id, t.days]));
      // Push tasks to the right until no rule is broken any more.
      for (let changed = true; changed;) {
        changed = false;
        const push = (id: string, to: number) => {
          if (at.get(id)! >= to) return;
          at.set(id, to);
          changed = true;
        };
        for (const t of plan.tasks) {
          if (!t.notBefore) continue;
          push(t.id, calendar.indexOf(toDay(t.notBefore)) + (t.days ? 0 : 1));
        }
        for (const l of plan.links) {
          const from = at.get(l.from)! + (l.type[0] === 'F' ? days.get(l.from)! : 0);
          push(l.to, from + l.lag - (l.type[1] === 'F' ? days.get(l.to)! : 0));
        }
      }
      for (const [id, slot] of slots) expect(slot.start).toBe(at.get(id));
    }
  });

  it('slack is exactly how long a task can be late', () => {
    for (let round = 0; round < 80; round++) {
      const plan = randomPlan();
      const before = schedule(plan);
      for (const [id, slot] of before.slots) {
        for (const days of [slot.freeSlack, slot.freeSlack + 1, slot.slack, slot.slack + 1]) {
          const after = schedule(plan, { id, kind: 'late', days });
          expect(after.finish - before.finish).toBe(Math.max(0, days - slot.slack));
          const others = moves(before, after).filter((m) => m.task.id !== id);
          if (days <= slot.freeSlack) expect(others).toEqual([]);
          else expect(others.length > 0 || after.finish > before.finish).toBe(true);
        }
      }
    }
  });
});

describe('what if', () => {
  const plan = make('a2 b5 c1 d2', 'a>b a>c b>d c>d');

  it('absorbs a delay up to the slack, then passes on the rest', () => {
    const before = schedule(plan);
    const inside = schedule(plan, { id: 'c', kind: 'longer', days: 4 });
    expect(inside.finish).toBe(before.finish);
    const over = schedule(plan, { id: 'c', kind: 'longer', days: 6 });
    expect(over.finish - before.finish).toBe(2);
    expect(moves(before, over).map((m) => [m.task.id, m.start, m.end])).toEqual([
      ['c', 0, 6],
      ['d', 2, 2],
    ]);
  });

  it('a longer task does not delay one that only waits for its start', () => {
    const p = make('a2 b2', 'a>b:SS+1');
    const moved = (kind: 'late' | 'longer') =>
      moves(schedule(p), schedule(p, { id: 'a', kind, days: 3 })).map((m) => m.task.id);
    expect(moved('longer')).toEqual(['a']);
    expect(moved('late')).toEqual(['a', 'b']);
  });
});

describe('dragging', () => {
  const plan = make('a3 b2', 'a>b');
  const date = (p: Plan, id: string) => p.tasks.find((t) => t.id === id)!.notBefore;

  it('sets a date, and moves a weekend to Monday', () => {
    expect(date(moveTaskTo(plan, 'b', toDay('2027-01-13')), 'b')).toBe('2027-01-13');
    expect(date(moveTaskTo(plan, 'b', toDay('2027-01-16')), 'b')).toBe('2027-01-18');
  });

  it('drops the date when the dependencies hold the task anyway', () => {
    const later = moveTaskTo(plan, 'b', toDay('2027-01-13'));
    expect(date(moveTaskTo(later, 'b', toDay('2027-01-05')), 'b')).toBeNull();
    expect(date(moveTaskTo(later, 'b', toDay('2027-01-07')), 'b')).toBeNull();
  });

  it('puts a milestone on the day where it was dropped', () => {
    const m = make('a3 m0', 'a>m');
    expect(dates(moveTaskTo(m, 'm', toDay('2027-01-12')), 'm')).toBe('2027-01-12 2027-01-12');
    expect(date(moveTaskTo(m, 'm', toDay('2027-01-06')), 'm')).toBeNull();
  });

  it('changes the length, but keeps at least one day', () => {
    const days = (iso: string) => finishTaskOn(plan, 'a', toDay(iso), 999).tasks[0].days;
    expect(days('2027-01-11')).toBe(6);
    expect(days('2027-01-10')).toBe(5);
    expect(days('2026-12-01')).toBe(1);
  });
});

describe('baseline and sample', () => {
  it('measures later changes in working days', () => {
    const plan = takeBaseline(make('a5'));
    const longer = { ...plan, tasks: [{ ...plan.tasks[0], days: 7 }] };
    const now = schedule(longer);
    const old = latestBaselineDay(longer)!;
    expect(workingDaysBetween(now.calendar, old, now.finishDay)).toBe(2);
    expect(workingDaysBetween(now.calendar, now.finishDay, old)).toBe(-2);
  });

  it('the sample is under way on any day and has both kinds of tasks', () => {
    for (let d = toDay('2026-12-21'); d < toDay('2026-12-28'); d++) {
      const plan = samplePlan(d);
      const s = schedule(plan);
      expect(s.startDay).toBeLessThan(d);
      expect(s.finishDay).toBeGreaterThan(d);
      expect(s.critical).toBeGreaterThan(5);
      expect(s.critical).toBeLessThan(plan.tasks.length);
      expect(toDay(plan.target!)).toBeGreaterThan(s.finishDay);
    }
  });

  it('plans a thousand tasks quickly', () => {
    const links: Link[] = [];
    const tasks = Array.from({ length: 1000 }, (_, i) => {
      if (i) links.push({ from: `${i - 1}`, to: `${i}`, type: 'FS', lag: 0 });
      return { id: `${i}`, name: 'x', phase: '', days: 3, notBefore: null, progress: 0 };
    });
    const start = performance.now();
    const s = schedule({ ...emptyPlan('2027-01-04'), tasks, links });
    expect(s.finish - s.start).toBe(3000);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
