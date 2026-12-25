import { Component, computed, inject, signal } from '@angular/core';
import { rHistogram, rValues } from '../engine/stats';
import { JournalStore } from '../journal-store';

@Component({
  selector: 'app-r-histogram',
  template: `
    <section class="panel flex h-full flex-col" aria-label="How trades end">
      <h2 class="title">How trades end</h2>
      <p class="hint mt-0.5">Trades by result. 1R is what the trade risked, from entry to stop.</p>
      @if (total()) {
        <ul class="relative mt-6 flex min-h-44 flex-1 items-end gap-0.5 border-b border-muted">
          @for (b of bins(); track b.label; let i = $index) {
            <li
              class="group relative flex h-full flex-1 flex-col justify-end"
              (pointerenter)="active.set(i)"
              (pointerleave)="active.set(null)"
            >
              <span class="sr-only">{{ b.label }}: {{ b.count }} trades</span>
              @if (b.count === highest() || active() === i) {
                <span class="num text-center text-xs" aria-hidden="true">{{ b.count }}</span>
              }
              <div
                class="rounded-t"
                aria-hidden="true"
                [class]="b.to <= 0 ? 'bg-loss' : 'bg-gain'"
                [class.opacity-55]="active() !== null && active() !== i"
                [style.height.%]="(b.count / highest()) * 88"
              ></div>
              @if (active() === i) {
                <span class="tip top-full left-1/2 mt-6 -translate-x-1/2" aria-hidden="true">{{
                  b.label
                }}</span>
              }
            </li>
          }
        </ul>
        <div class="num relative mt-1 h-5 text-xs text-muted" aria-hidden="true">
          @for (t of axis(); track t.r) {
            <span class="absolute -translate-x-1/2" [style.left.%]="t.at">{{ t.label }}R</span>
          }
        </div>
      } @else {
        <p class="hint my-auto py-10 text-center">Trades need a stop to show up here.</p>
      }
    </section>
  `,
})
export class RHistogram {
  private readonly store = inject(JournalStore);
  readonly active = signal<number | null>(null);
  readonly bins = computed(() => rHistogram(rValues(this.store.closed())));
  readonly total = computed(() => this.bins().reduce((n, b) => n + b.count, 0));
  readonly highest = computed(() => Math.max(1, ...this.bins().map((b) => b.count)));
  readonly axis = computed(() => {
    const bins = this.bins();
    return bins.flatMap((b, i) =>
      Number.isInteger(b.from)
        ? [{ r: b.from, label: String(b.from).replace('-', '−'), at: (i / bins.length) * 100 }]
        : [],
    );
  });
}
