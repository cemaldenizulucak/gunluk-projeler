import { Component, computed, inject } from '@angular/core';
import { ConverterStore } from '../converter.store';
import { convert, currencyName, formatMoney } from '../lib/money';
import { POPULAR } from '../lib/pairs';

@Component({
  selector: 'app-quick-table',
  template: `
    <section class="card" aria-labelledby="quick-title">
      <h2 id="quick-title" class="card-title">{{ heading() }}</h2>
      @if (rows().length === 0) {
        <p class="text-sm text-slate-500 dark:text-slate-400">
          Enter an amount to see it in other currencies.
        </p>
      } @else {
        <ul class="divide-y divide-slate-100 text-sm dark:divide-slate-800" data-testid="quick">
          @for (r of rows(); track r.code) {
            <li>
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 px-1 py-2 text-left hover:text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:hover:text-indigo-400"
                [attr.aria-label]="'Convert to ' + r.name"
                (click)="s.to.set(r.code)"
              >
                <span
                  ><span class="font-semibold">{{ r.code }}</span>
                  <span class="ml-1.5 text-slate-500 dark:text-slate-400">{{ r.name }}</span></span
                >
                <span class="font-medium tabular-nums">{{ r.value }}</span>
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class QuickTable {
  protected readonly s = inject(ConverterStore);

  protected readonly heading = computed(() => {
    const a = this.s.amount();
    return a.ok
      ? `${formatMoney(a.value, this.s.from())} in other currencies`
      : 'In other currencies';
  });

  protected readonly rows = computed(() => {
    const a = this.s.amount();
    if (!a.ok || !this.s.table()) return [];
    return POPULAR.filter((c) => c !== this.s.from() && this.s.codes().includes(c)).map((code) => {
      const r = this.s.rateFor(this.s.from(), code);
      return {
        code,
        name: currencyName(code),
        value: r === undefined ? '–' : formatMoney(convert(a.value, r), code),
      };
    });
  });
}
