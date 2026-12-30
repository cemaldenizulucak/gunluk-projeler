import { Injectable } from '@angular/core';
import { CalEvent } from './engine/events';

/** Events in IndexedDB, one record each, so that saving one change does not rewrite the calendar. */
@Injectable({ providedIn: 'root' })
export class EventDb {
  private db: Promise<IDBDatabase> | null = null;
  private saved = new Map<string, CalEvent>();
  private queue: Promise<unknown> = Promise.resolve();

  private open(): Promise<IDBDatabase> {
    return (this.db ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('standing-calendar', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('events', { keyPath: 'id' });
        request.result.createObjectStore('meta');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));
  }

  /** `null` on the very first visit, an empty list if the person deleted everything. */
  async load(): Promise<CalEvent[] | null> {
    const db = await this.open();
    const tx = db.transaction(['events', 'meta']);
    const events = tx.objectStore('events').getAll() as IDBRequest<CalEvent[]>;
    const started = tx.objectStore('meta').get('started');
    await done(tx);
    this.saved = new Map(events.result.map((e) => [e.id, e]));
    return started.result ? events.result : null;
  }

  /** Writes only what differs from the last save. Saves run one after the other. */
  save(events: CalEvent[]): Promise<void> {
    const run = this.queue.then(async () => {
      const db = await this.open();
      const tx = db.transaction(['events', 'meta'], 'readwrite');
      const store = tx.objectStore('events');
      const next = new Map(events.map((e) => [e.id, e]));
      for (const e of events) if (this.saved.get(e.id) !== e) store.put(e);
      for (const id of this.saved.keys()) if (!next.has(id)) store.delete(id);
      tx.objectStore('meta').put(true, 'started');
      await done(tx);
      this.saved = next;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
