import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, Transaction, TxFilter } from '../lib/ledger';
import { Currency, money, shortDate } from '../lib/format';

@Component({
  selector: 'app-tx-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-3 flex flex-wrap items-end gap-2">
      <h2 class="card-title !mb-0 mr-auto self-center">Transactions</h2>
      <div class="w-full sm:w-auto">
        <label class="sr-only" for="q">Search</label>
        <input id="q" type="search" class="field sm:!w-44" placeholder="Search note or category" [value]="filter().query"
          (input)="set('query', $any($event.target).value)" />
      </div>
      <div>
        <label class="sr-only" for="ftype">Type</label>
        <select id="ftype" class="field" (change)="set('type', $any($event.target).value)">
          <option value="all" [selected]="filter().type === 'all'">All types</option>
          <option value="income" [selected]="filter().type === 'income'">Income</option>
          <option value="expense" [selected]="filter().type === 'expense'">Expenses</option>
        </select>
      </div>
      <div>
        <label class="sr-only" for="fcat">Category</label>
        <select id="fcat" class="field" (change)="set('category', $any($event.target).value)">
          <option value="all" [selected]="filter().category === 'all'">All categories</option>
          <optgroup label="Expenses">
            @for (c of expenseCats; track c) {
              <option [value]="c" [selected]="filter().category === c">{{ c }}</option>
            }
          </optgroup>
          <optgroup label="Income">
            @for (c of incomeCats; track c) {
              <option [value]="c" [selected]="filter().category === c">{{ c }}</option>
            }
          </optgroup>
        </select>
      </div>
      <button type="button" class="btn-ghost" (click)="exportCsv.emit()" [disabled]="!rows().length">⬇ CSV</button>
    </div>

    <p class="sr-only" aria-live="polite" data-testid="row-count">{{ rows().length }} of {{ total() }} transactions shown</p>

    @if (rows().length) {
      <ul class="divide-y divide-slate-100 dark:divide-slate-800">
        @for (t of rows(); track t.id) {
          <li class="flex items-center gap-3 py-2.5" data-testid="tx-row">
            <span class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold"
              [class]="t.type === 'income' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'"
              aria-hidden="true">{{ t.type === 'income' ? '+' : '−' }}</span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">{{ t.note || t.category }}</p>
              <p class="truncate text-xs text-slate-500 dark:text-slate-400">{{ t.category }} · {{ shortDate(t.date) }}</p>
            </div>
            <span class="text-sm font-semibold tabular-nums" [class]="t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''">
              {{ t.type === 'income' ? '+' : '−' }}{{ money(t.amount, currency()) }}
            </span>
            <div class="flex shrink-0">
              <button type="button" class="icon-btn" (click)="edit.emit(t)" [attr.aria-label]="'Edit ' + (t.note || t.category)">✎</button>
              <button type="button" class="icon-btn hover:!text-rose-600" (click)="remove.emit(t.id)" [attr.aria-label]="'Delete ' + (t.note || t.category)">🗑</button>
            </div>
          </li>
        }
      </ul>
    } @else if (total()) {
      <p class="empty">No transactions match these filters.</p>
    } @else {
      <p class="empty">Nothing recorded this month.</p>
    }
  `,
})
export class TxList {
  readonly rows = input.required<Transaction[]>();
  readonly total = input.required<number>();
  readonly filter = input.required<TxFilter>();
  readonly currency = input<Currency>('USD');
  readonly filterChange = output<TxFilter>();
  readonly edit = output<Transaction>();
  readonly remove = output<string>();
  readonly exportCsv = output<void>();

  protected readonly expenseCats = EXPENSE_CATEGORIES;
  protected readonly incomeCats = INCOME_CATEGORIES;
  protected readonly money = money;
  protected readonly shortDate = shortDate;

  protected set<K extends keyof TxFilter>(key: K, value: TxFilter[K]) {
    this.filterChange.emit({ ...this.filter(), [key]: value });
  }
}
