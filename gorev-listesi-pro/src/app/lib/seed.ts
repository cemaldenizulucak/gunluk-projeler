import { addDays } from './dates';
import { Task } from './types';

/** A few example tasks for the very first visit, dated relative to today so the views are never empty. */
export function seedTasks(today: string, now = Date.now()): Task[] {
  const t = (
    i: number,
    title: string,
    extra: Partial<Task> = {},
  ): Task => ({
    id: `seed-${i}`,
    title,
    notes: '',
    priority: 'none',
    due: null,
    tags: [],
    done: false,
    createdAt: now - i * 60_000,
    completedAt: null,
    ...extra,
  });
  return [
    t(1, 'Try the keyboard: press ? for all shortcuts', { priority: 'high', due: today, tags: ['welcome'] }),
    t(2, 'Prepare sprint demo slides', { priority: 'high', due: addDays(today, 1), tags: ['work'] }),
    t(3, 'Renew library books', { priority: 'medium', due: addDays(today, -2), tags: ['home'] }),
    t(4, 'Review pull request for the login form', {
      priority: 'medium',
      due: addDays(today, 3),
      tags: ['work', 'code'],
      notes: 'Check the error messages and the screen-reader labels.',
    }),
    t(5, 'Book dentist appointment', { priority: 'low', due: addDays(today, 10), tags: ['health'] }),
    t(6, 'Read the Angular signals guide', { tags: ['learning'] }),
    t(7, 'Quick add understands !high @tomorrow #tag', {
      done: true,
      completedAt: now - 3_600_000,
      tags: ['welcome'],
    }),
  ];
}
