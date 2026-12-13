import { Component, inject } from '@angular/core';
import { ConverterStore } from '../converter.store';
import { formatRate } from '../lib/money';
import { Pair, pairKey } from '../lib/pairs';

@Component({
  selector: 'app-favorites-list',
  template: `
    <section class="card" aria-labelledby="fav-title">
      <h2 id="fav-title" class="card-title">Saved pairs</h2>
      @if (s.favorites().length === 0) {
        <p class="text-sm text-slate-500 dark:text-slate-400" data-testid="fav-empty">
          No saved pairs yet. Press ☆ Save pair (or F) to keep one here.
        </p>
      } @else {
        <ul class="space-y-1.5" data-testid="favorites">
          @for (f of s.favorites(); track key(f)) {
            <li class="flex items-center gap-1">
              <button
                type="button"
                class="flex flex-1 items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:hover:bg-slate-800"
                [class]="active(f) ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''"
                [attr.aria-current]="active(f) ? 'true' : null"
                (click)="s.setPair(f.from, f.to)"
              >
                <span class="font-semibold">{{ f.from }} → {{ f.to }}</span>
                <span class="tabular-nums text-slate-600 dark:text-slate-300">{{ rate(f) }}</span>
              </button>
              <button
                type="button"
                class="btn !border-transparent !bg-transparent !px-2 !shadow-none"
                [attr.aria-label]="'Remove ' + f.from + ' to ' + f.to"
                (click)="s.removeFavorite(f)"
              >
                ✕
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class FavoritesList {
  protected readonly s = inject(ConverterStore);
  protected readonly key = pairKey;

  protected active(f: Pair): boolean {
    return f.from === this.s.from() && f.to === this.s.to();
  }

  protected rate(f: Pair): string {
    const r = this.s.rateFor(f.from, f.to);
    return r === undefined ? '–' : formatRate(r);
  }
}
