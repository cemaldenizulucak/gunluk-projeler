import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SavedPlan } from '../lib/history';
import { formatMoney, formatPrice, formatQty } from '../lib/risk';

@Component({
  selector: 'app-plan-list',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="plans-title">
      <div class="mb-3 flex items-center justify-between gap-2">
        <h2 id="plans-title" class="card-title !mb-0">Saved plans ({{ plans().length }})</h2>
        @if (plans().length) {
          <button type="button" class="btn-ghost !px-2 !py-1 text-xs" (click)="exportCsv.emit()">
            Export CSV
          </button>
        }
      </div>
      @if (plans().length) {
        <ul class="divide-y divide-slate-100 dark:divide-slate-800" data-testid="plans">
          @for (p of plans(); track p.id) {
            <li class="flex items-center gap-2 py-2">
              <button
                type="button"
                class="min-w-0 flex-1 rounded-md px-1 text-left hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:hover:bg-slate-800"
                (click)="open.emit(p)"
              >
                <span class="flex items-center gap-2 text-sm font-semibold">
                  {{ p.symbol }}
                  <span
                    class="text-[10px] uppercase"
                    [class]="p.summary.direction === 'long' ? 'text-emerald-600' : 'text-rose-600'"
                    >{{ p.summary.direction }}</span
                  >
                  @if (p.summary.rewardRisk !== null) {
                    <span class="text-xs font-normal text-slate-500"
                      >1:{{ p.summary.rewardRisk.toFixed(2) }}</span
                    >
                  }
                </span>
                <span class="block truncate text-xs text-slate-500 dark:text-slate-400">
                  {{ qty(p.summary.qty) }} &#64; {{ price(p.input.entry) }} · risk
                  {{ money(p.summary.riskAmount, p.currency) }} ·
                  {{ p.savedAt | date: 'MMM d, HH:mm' }}
                </span>
              </button>
              <button
                type="button"
                class="btn-ghost !px-2"
                (click)="remove.emit(p)"
                [attr.aria-label]="'Delete plan ' + p.symbol"
              >
                🗑
              </button>
            </li>
          }
        </ul>
      } @else {
        <p class="text-sm text-slate-500 dark:text-slate-400" data-testid="empty-plans">
          No saved plans yet. Press <kbd class="kbd">Ctrl</kbd> + <kbd class="kbd">S</kbd> or “Save
          plan” to keep this setup.
        </p>
      }
    </section>
  `,
})
export class PlanList {
  readonly plans = input.required<SavedPlan[]>();
  readonly open = output<SavedPlan>();
  readonly remove = output<SavedPlan>();
  readonly exportCsv = output<void>();
  readonly money = formatMoney;
  readonly price = formatPrice;
  readonly qty = formatQty;
}
