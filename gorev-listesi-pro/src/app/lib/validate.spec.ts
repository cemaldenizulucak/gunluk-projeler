import { parseBackup, toBackup, toTask } from './validate';
import { seedTasks } from './seed';

describe('backup import/export', () => {
  it('round-trips an export', () => {
    const tasks = seedTasks('2026-12-17', 1000);
    expect(parseBackup(JSON.stringify(toBackup(tasks)))).toEqual(tasks);
  });

  it('accepts a bare array and fills defaults', () => {
    const [t] = parseBackup('[{"id":"a","title":" Hi ","tags":["X","x"]}]');
    expect(t).toMatchObject({ id: 'a', title: 'Hi', priority: 'none', due: null, tags: ['x'], done: false });
  });

  it('explains what is wrong', () => {
    expect(() => parseBackup('{oops')).toThrow('not valid JSON');
    expect(() => parseBackup('{"items":[]}')).toThrow('No "tasks" list');
    expect(() => parseBackup('[{"id":"a"}]')).toThrow('Task #1 has no title');
    expect(() => parseBackup('[{"id":"a","title":"x","priority":"asap"}]')).toThrow('unknown priority');
    expect(() => parseBackup('[{"id":"a","title":"x","due":"2026-13-01"}]')).toThrow('invalid due date');
    expect(() => parseBackup('[{"id":"a","title":"x"},{"id":"a","title":"y"}]')).toThrow('Duplicate');
  });

  it('only keeps completedAt for done tasks', () => {
    expect(toTask({ id: 'a', title: 'x', completedAt: 5 }, 0).completedAt).toBeNull();
    expect(toTask({ id: 'a', title: 'x', done: true, completedAt: 5 }, 0).completedAt).toBe(5);
  });
});
