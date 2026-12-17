import { countByView, filterTasks, sortTasks, tagCounts } from './filter';
import { Task } from './types';

const today = '2026-12-17';
const mk = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: '',
  priority: 'none',
  due: null,
  tags: [],
  done: false,
  createdAt: 0,
  completedAt: null,
  ...extra,
});

const tasks: Task[] = [
  mk('late', { due: '2026-12-10', priority: 'low', tags: ['home'] }),
  mk('today', { due: today, priority: 'high', tags: ['work'] }),
  mk('soon', { due: '2026-12-20', priority: 'medium', notes: 'call the bank', tags: ['work'] }),
  mk('far', { due: '2027-02-01' }),
  mk('nodate', { priority: 'high', createdAt: 5 }),
  mk('finished', { done: true, completedAt: 10, tags: ['work'] }),
];
const ids = (list: Task[]) => list.map((t) => t.id);
const all = { query: '', priority: 'any' as const, tag: null };

describe('filterTasks', () => {
  it('splits tasks into views', () => {
    expect(ids(filterTasks(tasks, { ...all, view: 'inbox' }, today))).toEqual(['late', 'today', 'soon', 'far', 'nodate']);
    expect(ids(filterTasks(tasks, { ...all, view: 'today' }, today))).toEqual(['late', 'today']);
    expect(ids(filterTasks(tasks, { ...all, view: 'upcoming' }, today))).toEqual(['today', 'soon']);
    expect(ids(filterTasks(tasks, { ...all, view: 'overdue' }, today))).toEqual(['late']);
    expect(ids(filterTasks(tasks, { ...all, view: 'done' }, today))).toEqual(['finished']);
  });

  it('combines search, priority and tag filters', () => {
    expect(ids(filterTasks(tasks, { ...all, view: 'inbox', query: 'BANK' }, today))).toEqual(['soon']);
    expect(ids(filterTasks(tasks, { ...all, view: 'inbox', query: '#work' }, today))).toEqual(['today', 'soon']);
    expect(ids(filterTasks(tasks, { ...all, view: 'inbox', priority: 'high' }, today))).toEqual(['today', 'nodate']);
    expect(ids(filterTasks(tasks, { ...all, view: 'inbox', tag: 'work', priority: 'medium' }, today))).toEqual(['soon']);
  });

  it('counts every view at once', () => {
    expect(countByView(tasks, today)).toEqual({ inbox: 5, today: 2, upcoming: 2, overdue: 1, done: 1 });
  });

  it('counts tags on open tasks only', () => {
    expect(tagCounts(tasks)).toEqual([
      { tag: 'work', count: 2 },
      { tag: 'home', count: 1 },
    ]);
  });
});

describe('sortTasks', () => {
  const open = tasks.filter((t) => !t.done);
  it('smart sort: by due date, then priority, undated last', () => {
    expect(ids(sortTasks(open, 'smart'))).toEqual(['late', 'today', 'soon', 'far', 'nodate']);
  });
  it('priority sort', () => {
    expect(ids(sortTasks(open, 'priority'))).toEqual(['today', 'nodate', 'soon', 'late', 'far']);
  });
  it('title sort and does not mutate the input', () => {
    const copy = [...open];
    expect(ids(sortTasks(open, 'title'))).toEqual(['far', 'late', 'nodate', 'soon', 'today']);
    expect(open).toEqual(copy);
  });
});
