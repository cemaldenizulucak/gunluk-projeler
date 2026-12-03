import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { BudgetLine, Budgets, EXPENSE_CATEGORIES, ExpenseCategory, centsToInput, parseAmount } from '../lib/ledger';
import { Currency, money, pct } from '../lib/format';

@Component({
  selector: 'app-budget-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 class="card-title !mb-0">Monthly budgets</h2>
      <button type="button" class="btn-ghost !py-1 text-xs" (click)="editing.set(!editing())" [attr.aria-expanded]="editing()">
        {{ editing() ? 'Done' : 'Edit budgets' }}
      </button>
    </div>

    @if (editing()) {
      <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        @for (c of categories; track c) {
          <li class="flex items-center gap-2">
            <label class="flex-1 truncate text-sm" [for]="'b-' + c">{{ c }}</label>
            <input class="field !w-28 text-right tabular-nums" [id]="'b-' + c" inputmode="decimal" placeholder="No limit"
              [value]="valueFor(c)" (change)="update(c, $any($event.target).value)" />
          </li>
        }
      </ul>
      <p class="mt-2 text-xs text-slate-500 dark:text-slate-400">Leave empty for no limit. Saved automatically.</p>
    } @else if (lines().length) {
      <ul class="space-y-3">
        @for (l of lines(); track l.category) {
          <li>
            <div class="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span class="font-medium">{{ l.category }}</span>
              <span class="tabular-nums text-slate-600 dark:text-slate-400">
                {{ money(l.spent, currency()) }} <span class="text-slate-400">/ {{ money(l.budget, currency(), 0) }}</span>
              </span>
            </div>
            <div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar"
              [attr.aria-label]="l.category + ' budget used'" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="Math.round(l.ratio * 100)">
              <div class="h-full rounded-full transition-all" [class]="barClass[l.state]" [style.width.%]="Math.min(100, l.ratio * 100)"></div>
            </div>
            @if (l.state === 'over') {
              <p class="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">Over by {{ money(l.spent - l.budget, currency()) }}</p>
            } @else if (l.state === 'warn') {
              <p class="mt-1 text-xs text-amber-600 dark:text-amber-400">{{ pct(l.ratio) }} used</p>
            }
          </li>
        }
      </ul>
    } @else {
      <p class="empty">No budgets yet. Set a monthly limit per category to track it here.</p>
    }
  `,
})
export class BudgetList {
  readonly lines = input.required<BudgetLine[]>();
  readonly budgets = input.required<Budgets>();
  readonly currency = input<Currency>('USD');
  readonly changed = output<{ category: ExpenseCategory; cents: number | null }>();

  protected readonly editing = signal(false);
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly money = money;
  protected readonly pct = pct;
  protected readonly Math = Math;
  protected readonly barClass = { ok: 'bg-emerald-500', warn: 'bg-amber-500', over: 'bg-rose-500' };

  protected valueFor(c: ExpenseCategory) {
    const v = this.budgets()[c];
    return v ? centsToInput(v) : '';
  }

  protected update(category: ExpenseCategory, raw: string) {
    this.changed.emit({ category, cents: raw.trim() ? parseAmount(raw) : null });
  }
}
