import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Invoice, calculateTotals, formatDate, formatMoney, isOverdue } from '../lib/invoice';

/** Saved invoices with search, totals and open / duplicate / delete actions. */
@Component({
  selector: 'app-invoice-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="saved-title">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="saved-title" class="card-title mb-0">Saved invoices</h2>
        @if (invoices().length) {
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Outstanding: <span class="font-semibold" data-testid="outstanding">{{ outstanding() }}</span>
          </p>
        }
      </div>

      @if (invoices().length === 0) {
        <p class="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400" data-testid="empty-list">
          Nothing saved yet. Fill in the invoice and press <kbd class="kbd">Save</kbd> (or <kbd class="kbd">Ctrl</kbd>+<kbd class="kbd">S</kbd>).
        </p>
      } @else {
        <label class="mb-3 block">
          <span class="sr-only">Search invoices</span>
          <input class="field" type="search" placeholder="Search by number or client…" [value]="query()" (input)="query.set($any($event.target).value)" />
        </label>
        <ul class="divide-y divide-slate-200 dark:divide-slate-700">
          @for (row of rows(); track row.inv.id) {
            <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2" [class.active-row]="row.inv.id === activeId()" data-testid="saved-row">
              <button type="button" class="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded" (click)="open.emit(row.inv)">
                <span class="block truncate font-mono text-sm">{{ row.inv.number }}</span>
                <span class="block truncate text-xs text-slate-500 dark:text-slate-400">{{ row.inv.to.name || 'No client' }} · {{ row.date }}</span>
              </button>
              <span class="text-sm font-medium tabular-nums">{{ row.total }}</span>
              <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase" [class]="row.badge">{{ row.label }}</span>
              <span class="flex gap-1">
                <button type="button" class="btn-ghost text-xs" (click)="duplicate.emit(row.inv)" [attr.aria-label]="'Duplicate ' + row.inv.number">Copy</button>
                <button type="button" class="btn-ghost text-xs text-rose-600 dark:text-rose-400" (click)="remove.emit(row.inv)" [attr.aria-label]="'Delete ' + row.inv.number">Delete</button>
              </span>
            </li>
          } @empty {
            <li class="py-4 text-center text-sm text-slate-500">No invoice matches “{{ query() }}”.</li>
          }
        </ul>
      }
    </section>
  `,
})
export class InvoiceList {
  readonly invoices = input.required<Invoice[]>();
  readonly activeId = input<string | null>(null);
  readonly open = output<Invoice>();
  readonly duplicate = output<Invoice>();
  readonly remove = output<Invoice>();

  readonly query = signal('');

  readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.invoices()
      .filter((i) => !q || i.number.toLowerCase().includes(q) || i.to.name.toLowerCase().includes(q))
      .map((inv) => {
        const overdue = isOverdue(inv);
        const label = overdue ? 'overdue' : inv.status;
        const badge = overdue
          ? 'bg-rose-100 text-rose-700'
          : inv.status === 'paid'
            ? 'bg-emerald-100 text-emerald-700'
            : inv.status === 'sent'
              ? 'bg-sky-100 text-sky-700'
              : 'bg-slate-100 text-slate-600';
        return {
          inv,
          label,
          badge,
          date: formatDate(inv.issueDate),
          total: formatMoney(calculateTotals(inv).total, inv.currency),
        };
      });
  });

  /** Unpaid totals per currency, e.g. "$1,200.00 · €300.00". */
  readonly outstanding = computed(() => {
    const sums = new Map<Invoice['currency'], number>();
    for (const inv of this.invoices()) {
      if (inv.status === 'paid') continue;
      sums.set(inv.currency, (sums.get(inv.currency) ?? 0) + calculateTotals(inv).total);
    }
    if (sums.size === 0) return 'all paid';
    return [...sums].map(([c, v]) => formatMoney(v, c)).join(' · ');
  });
}
