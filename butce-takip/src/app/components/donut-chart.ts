import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Slice } from '../lib/ledger';
import { Currency, money, pct } from '../lib/format';

export const PALETTE = ['#6366f1', '#14b8a6', '#f59e0b', '#ec4899', '#0ea5e9', '#84cc16', '#a855f7', '#f97316', '#64748b'];
const R = 15.915; // circumference ≈ 100, so dash lengths are percentages

@Component({
  selector: 'app-donut-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (arcs().length) {
      <div class="flex flex-col items-center gap-4">
        <div class="relative shrink-0">
          <svg viewBox="0 0 42 42" class="size-40 -rotate-90" role="img" [attr.aria-label]="label()">
            <circle cx="21" cy="21" [attr.r]="R" fill="none" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="5" />
            @for (a of arcs(); track a.key) {
              <circle cx="21" cy="21" [attr.r]="R" fill="none" [attr.stroke]="a.color" stroke-width="5"
                [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset"><title>{{ a.key }}: {{ money(a.value, currency()) }}</title></circle>
            }
          </svg>
          <div class="absolute inset-0 grid place-content-center text-center" aria-hidden="true">
            <span class="text-[11px] text-slate-500 dark:text-slate-400">Spent</span>
            <span class="text-sm font-semibold tabular-nums">{{ money(total(), currency(), 0) }}</span>
          </div>
        </div>
        <ul class="w-full space-y-1.5 text-sm">
          @for (a of arcs(); track a.key) {
            <li class="flex items-center gap-2">
              <span class="size-2.5 shrink-0 rounded-sm" [style.background]="a.color" aria-hidden="true"></span>
              <span class="flex-1 truncate">{{ a.key }}</span>
              <span class="tabular-nums">{{ money(a.value, currency()) }}</span>
              <span class="w-10 text-right tabular-nums text-slate-500 dark:text-slate-400">{{ pct(a.share) }}</span>
            </li>
          }
        </ul>
      </div>
    } @else {
      <p class="empty">No expenses this month yet.</p>
    }
  `,
})
export class DonutChart {
  protected readonly R = R;
  readonly slices = input.required<Slice[]>();
  readonly currency = input<Currency>('USD');
  protected readonly money = money;
  protected readonly pct = pct;

  protected readonly total = computed(() => this.slices().reduce((s, x) => s + x.value, 0));

  protected readonly arcs = computed(() => {
    let acc = 0;
    return this.slices().map((s, i) => {
      const len = s.share * 100;
      const arc = { ...s, color: PALETTE[i % PALETTE.length], dash: `${len} ${100 - len}`, offset: -acc };
      acc += len;
      return arc;
    });
  });

  protected readonly label = computed(
    () => 'Spending by category: ' + this.slices().map((s) => `${s.key} ${pct(s.share)}`).join(', '),
  );
}
