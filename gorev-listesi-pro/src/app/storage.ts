import { InjectionToken } from '@angular/core';
import { toIsoDate } from './lib/dates';
import { Task } from './lib/types';

/** Persistence for tasks. localStorage in the browser, memory in tests. */
export interface TaskStorage {
  /** null on the very first visit, so the app can show example tasks. */
  load(): Task[] | null;
  save(tasks: Task[]): void;
}

const KEY = 'gorev-listesi-pro:tasks';

export class LocalTaskStorage implements TaskStorage {
  constructor(private readonly ls: Storage) {}

  load(): Task[] | null {
    const raw = this.ls.getItem(KEY);
    if (raw === null) return null;
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data) ? (data as Task[]) : [];
    } catch {
      return [];
    }
  }

  save(tasks: Task[]): void {
    try {
      this.ls.setItem(KEY, JSON.stringify(tasks));
    } catch {
      // Quota or private mode: keep working in memory rather than crash.
    }
  }
}

export class MemoryTaskStorage implements TaskStorage {
  saves = 0;
  constructor(private data: Task[] | null = null) {}
  load() {
    return this.data ? structuredClone(this.data) : null;
  }
  save(tasks: Task[]) {
    this.saves++;
    this.data = structuredClone(tasks);
  }
}

export const TASK_STORAGE = new InjectionToken<TaskStorage>('TaskStorage', {
  providedIn: 'root',
  factory: () =>
    typeof localStorage !== 'undefined' ? new LocalTaskStorage(localStorage) : new MemoryTaskStorage(),
});

/** "Today" as YYYY-MM-DD. A token so tests can pin the date. */
export const TODAY = new InjectionToken<() => string>('Today', {
  providedIn: 'root',
  factory: () => () => toIsoDate(new Date()),
});
