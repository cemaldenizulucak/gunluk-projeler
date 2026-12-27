import {
  emptyPlan,
  findPath,
  insertTask,
  linkProblem,
  phases,
  readPlan,
  removeTask,
  shiftTask,
  type Link,
  type Plan,
  type Task,
} from './plan';
import { samplePlan } from './sample';
import { toDay } from './calendar';

const task = (id: string, phase = ''): Task => ({
  id,
  name: id.toUpperCase(),
  phase,
  days: 2,
  notBefore: null,
  progress: 0,
});
const link = (from: string, to: string): Link => ({ from, to, type: 'FS', lag: 0 });
const plan = (ids: string, links: Link[] = []): Plan => ({
  ...emptyPlan('2027-01-04'),
  tasks: ids.split(' ').map((id) => task(id)),
  links,
});
const ids = (p: Plan) => p.tasks.map((t) => t.id).join(' ');

describe('links', () => {
  const chain = plan('a b c d', [link('a', 'b'), link('b', 'c')]);

  it('finds the way between two tasks', () => {
    expect(findPath(chain.links, 'a', 'c')).toEqual(['a', 'b', 'c']);
    expect(findPath(chain.links, 'c', 'a')).toBeNull();
  });

  it('refuses a loop and names it', () => {
    expect(linkProblem(chain, 'c', 'a')).toBe('That would make a loop: A → B → C → A.');
  });

  it('refuses a link to itself and a second link', () => {
    expect(linkProblem(chain, 'a', 'a')).toContain('itself');
    expect(linkProblem(chain, 'a', 'b')).toContain('already');
    expect(linkProblem(chain, 'a', 'd')).toBeNull();
  });
});

describe('editing', () => {
  it('joins the neighbours of a deleted task', () => {
    const p = removeTask(plan('a b c', [link('a', 'b'), link('b', 'c')]), 'b');
    expect(ids(p)).toBe('a c');
    expect(p.links).toEqual([link('a', 'c')]);
  });

  it('does not double a link that exists', () => {
    const p = plan('a b c', [link('a', 'b'), link('b', 'c'), link('a', 'c')]);
    expect(removeTask(p, 'b').links).toEqual([link('a', 'c')]);
  });

  it('inserts after a task, or at the end', () => {
    expect(ids(insertTask(plan('a b'), task('x'), 'a'))).toBe('a x b');
    expect(ids(insertTask(plan('a b'), task('x'), null))).toBe('a b x');
  });

  it('moves a task inside its phase only', () => {
    const p = { ...plan('a'), tasks: [task('a', 'P'), task('b', 'Q'), task('c', 'P')] };
    expect(ids(shiftTask(p, 'a', 1))).toBe('c b a');
    expect(shiftTask(p, 'b', 1)).toBe(p);
    expect(phases(p.tasks).map((g) => [g.name, g.tasks.length])).toEqual([
      ['P', 2],
      ['Q', 1],
    ]);
  });
});

describe('readPlan', () => {
  const sample = samplePlan(toDay('2026-12-27'));
  const broken = (change: (p: any) => void) => {
    const copy = structuredClone(sample);
    change(copy);
    return () => readPlan(copy);
  };

  it('reads back what was saved', () => {
    expect(readPlan(JSON.parse(JSON.stringify(sample)))).toEqual(sample);
  });

  it('says what is wrong', () => {
    expect(() => readPlan([])).toThrow('not a Slackline plan');
    expect(broken((p) => (p.start = '2027-13-01'))).toThrow('start date');
    expect(broken((p) => (p.tasks[1].days = 2.5))).toThrow('Task 2 (“Measure the rooms”)');
    expect(broken((p) => (p.tasks[1].id = p.tasks[0].id))).toThrow('twice');
    expect(broken((p) => (p.links[0].from = 'ghost'))).toThrow('missing task');
    expect(broken((p) => (p.links[0].type = 'XX'))).toThrow('dependency');
    expect(broken((p) => p.links.push(link('open', 'lease')))).toThrow('loop');
  });

  it('drops extras that make no sense', () => {
    const p = broken((x) => {
      x.workdays = [false, false, false, false, false, false, false];
      x.holidays.push({ from: '2027-05-02', to: '2027-05-01', name: 'backwards' });
      x.baseline.ghost = { start: '2027-01-01', finish: '2027-01-01' };
      x.tasks[0].progress = 900;
    })();
    expect(p.workdays.filter(Boolean)).toHaveLength(5);
    expect(p.holidays).toHaveLength(1);
    expect(p.baseline).not.toHaveProperty('ghost');
    expect(p.tasks[0].progress).toBe(0);
  });
});
