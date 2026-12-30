import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { CalendarStore } from '../calendar-store';
import { fromIcs, Imported, toIcs } from '../engine/ics';
import { isoDay } from '../engine/format';
import { Icon } from './icon';

const MAX_SIZE = 5_000_000;

@Component({
  selector: 'app-file-dialog',
  imports: [Icon],
  template: `
    <div class="flex items-center justify-between">
      <h2 id="files-title" class="text-xl font-semibold">Import or export</h2>
      <button type="button" class="btn-icon" aria-label="Close" (click)="ref.close()">
        <app-icon name="close" />
      </button>
    </div>
    <p class="mt-1 text-muted">
      Calendar files end in .ics. Google Calendar, Outlook and Apple Calendar use them too.
    </p>

    <label class="mt-4 block"
      ><span class="label">Import a file</span>
      <input
        type="file"
        accept=".ics,text/calendar"
        class="field h-auto! py-2"
        (change)="read($event)"
      />
    </label>
    @if (error()) {
      <p class="mt-2 font-semibold text-red" role="alert">{{ error() }}</p>
    }
    @if (found(); as f) {
      <div class="mt-3 rounded-md bg-quiet p-3" aria-live="polite">
        <p class="font-semibold">
          {{ f.events.length }} {{ f.events.length === 1 ? 'event' : 'events' }},
          {{ repeating(f) }} of them repeating
        </p>
        @if (f.notes.length) {
          <ul class="mt-2 max-h-32 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
            @for (n of f.notes; track n) {
              <li>{{ n }}</li>
            }
          </ul>
        }
        @if (f.events.length) {
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <label class="flex items-center gap-2"
              >Add to
              <select #cal class="field w-auto!">
                @if (named()) {
                  <option value="">calendars as in the file</option>
                }
                @for (c of store.calendars(); track c.id) {
                  <option [value]="c.id">{{ c.name }}</option>
                }
              </select>
            </label>
            <button type="button" class="btn btn-main" (click)="add(f, cal.value)">Import</button>
          </div>
        }
      </div>
    }

    <div class="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
      <button type="button" class="btn" [disabled]="!store.events().length" (click)="save()">
        Export {{ store.events().length }} events
      </button>
      <button
        type="button"
        class="btn text-red"
        [disabled]="!store.events().length"
        (click)="store.clear(); ref.close()"
      >
        Delete all events
      </button>
    </div>
  `,
  host: { class: 'block w-[min(30rem,calc(100vw-2rem))] rounded-lg bg-surface p-5 shadow-xl' },
})
export class FileDialog {
  protected readonly store = inject(CalendarStore);
  protected readonly ref = inject(DialogRef);
  protected readonly found = signal<Imported | null>(null);
  /** True when the file names one of the calendars here, as every export of this app does. */
  protected readonly named = signal(false);
  protected readonly error = signal('');
  protected readonly repeating = (f: Imported) => f.events.filter((e) => e.rule).length;

  protected async read(e: Event): Promise<void> {
    const file = (e.target as HTMLInputElement).files?.[0];
    this.found.set(null);
    this.error.set('');
    if (!file) return;
    if (file.size > MAX_SIZE) return this.error.set('This file is larger than 5 MB.');
    try {
      let named = false;
      const result = fromIcs(await file.text(), this.store.zone(), 'work', (name) => {
        const id = this.store.calendars().find((c) => c.name === name)?.id;
        if (id) named = true;
        return id;
      });
      this.named.set(named);
      this.found.set(result);
      if (!result.events.length && !result.notes.length)
        this.error.set('There are no events in this file.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'This file could not be read.');
    }
  }

  protected add(f: Imported, cal: string): void {
    const put = <T extends { cal: string }>(x: T): T => (cal ? { ...x, cal } : x);
    this.store.importEvents(
      f.events.map((e) => ({
        ...put(e),
        moved: Object.fromEntries(Object.entries(e.moved).map(([k, m]) => [k, put(m)])),
      })),
    );
    this.ref.close();
  }

  protected save(): void {
    const text = toIcs(this.store.events(), Date.now(), this.store.calendarName);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `calendar-${isoDay(this.store.today())}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
