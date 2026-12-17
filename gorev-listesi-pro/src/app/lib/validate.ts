import { parseIsoDate } from './dates';
import { PRIORITIES, Priority, Task } from './types';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'task-list-pro';
  version: number;
  exportedAt: string;
  tasks: Task[];
}

export function toBackup(tasks: readonly Task[], now = new Date()): Backup {
  return { app: 'task-list-pro', version: BACKUP_VERSION, exportedAt: now.toISOString(), tasks: [...tasks] };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** Check one unknown value and turn it into a clean Task, or explain what is wrong. */
export function toTask(x: unknown, i: number): Task {
  const where = `Task #${i + 1}`;
  if (!isObj(x)) throw new Error(`${where} is not an object.`);
  const { id, title, notes, priority, due, tags, done, createdAt, completedAt } = x;
  if (typeof id !== 'string' || !id) throw new Error(`${where} has no id.`);
  if (typeof title !== 'string' || !title.trim()) throw new Error(`${where} has no title.`);
  if (priority !== undefined && !PRIORITIES.includes(priority as Priority))
    throw new Error(`${where} has an unknown priority "${String(priority)}".`);
  if (due !== undefined && due !== null && (typeof due !== 'string' || !parseIsoDate(due)))
    throw new Error(`${where} has an invalid due date.`);
  if (tags !== undefined && (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')))
    throw new Error(`${where} has invalid tags.`);
  const isDone = done === true;
  return {
    id,
    title: title.trim().slice(0, 200),
    notes: typeof notes === 'string' ? notes.slice(0, 2000) : '',
    priority: (priority as Priority | undefined) ?? 'none',
    due: (due as string | null | undefined) ?? null,
    tags: [...new Set(((tags as string[] | undefined) ?? []).map((t) => t.toLowerCase()))],
    done: isDone,
    createdAt: typeof createdAt === 'number' ? createdAt : Date.now(),
    completedAt: isDone ? (typeof completedAt === 'number' ? completedAt : Date.now()) : null,
  };
}

/** Parse an exported JSON file (or a bare array of tasks). Throws a readable Error on bad input. */
export function parseBackup(text: string): Task[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const list = Array.isArray(data) ? data : isObj(data) ? data['tasks'] : undefined;
  if (!Array.isArray(list)) throw new Error('No "tasks" list found in this file.');
  const tasks = list.map(toTask);
  const ids = new Set<string>();
  for (const t of tasks) {
    if (ids.has(t.id)) throw new Error(`Duplicate task id "${t.id}".`);
    ids.add(t.id);
  }
  return tasks;
}
