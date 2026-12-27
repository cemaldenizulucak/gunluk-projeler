import { Component, inject, output } from '@angular/core';
import { download, fileName, toCsv } from '../export';
import { PlanStore } from '../plan-store';
import { Modal } from './modal';

const MAX_FILE = 5_000_000;

@Component({
  selector: 'app-file-dialog',
  imports: [Modal],
  template: `
    <app-modal heading="Files" width="26rem" (closed)="closed.emit()" #modal>
      <div class="grid gap-5">
        <section class="grid gap-2">
          <h3 class="font-semibold">Save</h3>
          <button type="button" class="btn" (click)="saveJson(); modal.close()">
            Plan file (JSON)
          </button>
          <button
            type="button"
            class="btn"
            [disabled]="!store.plan().tasks.length"
            (click)="saveCsv(); modal.close()"
          >
            Task table (CSV)
          </button>
        </section>
        <section class="grid gap-2">
          <h3 class="font-semibold">Open</h3>
          <input
            #file
            type="file"
            accept=".json,application/json"
            class="sr-only"
            tabindex="-1"
            aria-label="Plan file"
            (change)="open(file).then(modal.close.bind(modal))"
          />
          <button type="button" class="btn" (click)="file.click()">Plan file (JSON)</button>
          <button type="button" class="btn" (click)="store.openSample(); modal.close()">
            Example plan
          </button>
          <button type="button" class="btn" (click)="store.startEmpty(); modal.close()">
            Empty plan
          </button>
          <p class="hint">This replaces the plan on screen. Undo brings it back.</p>
        </section>
      </div>
    </app-modal>
  `,
})
export class FileDialog {
  readonly store = inject(PlanStore);
  readonly closed = output<void>();

  private get name() {
    return fileName(this.store.plan().name);
  }

  saveJson() {
    const json = JSON.stringify(this.store.plan(), null, 2);
    download(`${this.name}.json`, 'application/json', json);
  }

  saveCsv() {
    // The mark at the start makes Excel read the file as UTF-8.
    download(
      `${this.name}.csv`,
      'text/csv',
      '\uFEFF' + toCsv(this.store.plan(), this.store.saved()),
    );
  }

  async open(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_FILE) this.store.message.set('This file is too large for a plan.');
    else this.store.open(await file.text());
  }
}
