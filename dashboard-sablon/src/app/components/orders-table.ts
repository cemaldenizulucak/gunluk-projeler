import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { Order, STATUSES, Status } from '../lib/data';
import { Sort, SortKey, paginate, searchOrders, sortOrders, toCsv } from '../lib/metrics';
import { money2, shortDate } from '../lib/format';

const COLUMNS: { key: SortKey; label: string; cls?: string }[] = [
  { key: 'id', label: 'Order' },
  { key: 'date', label: 'Date' },
  { key: 'customer', label: 'Customer' },
  { key: 'region', label: 'Region', cls: 'hidden md:table-cell' },
  { key: 'channel', label: 'Channel', cls: 'hidden lg:table-cell' },
  { key: 'product', label: 'Product', cls: 'hidden sm:table-cell' },
  { key: 'amount', label: 'Amount', cls: 'text-right' },
  { key: 'status', label: 'Status' },
];

@Component({
  selector: 'app-orders-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <label class="sr-only" for="order-search">Search orders</label>
      <input id="order-search" type="search" class="field max-w-xs flex-1" placeholder="Search order, customer, product…"
        [value]="query()" (input)="query.set($any($event.target).value)" />
      <label class="sr-only" for="status-filter">Status</label>
      <select id="status-filter" class="field w-auto" (change)="status.set($any($event.target).value)">
        <option value="all" [selected]="status() === 'all'">All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s" [selected]="status() === s">{{ s }}</option>
        }
      </select>
      <span class="ml-auto text-sm text-slate-500 dark:text-slate-400" data-testid="row-count" aria-live="polite">
        {{ filtered().length.toLocaleString('en-US') }} orders
      </span>
      <button type="button" class="btn-ghost border border-slate-300 dark:border-slate-700" (click)="exportCsv()" [disabled]="!filtered().length">
        Export CSV
      </button>
    </div>

    <div class="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500 uppercase dark:bg-slate-800/60 dark:text-slate-400">
          <tr>
            @for (c of columns; track c.key) {
              <th scope="col" class="px-3 py-2 font-medium" [class]="c.cls ?? ''" [attr.aria-sort]="ariaSort(c.key)">
                <button type="button" class="inline-flex items-center gap-1 rounded hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:hover:text-white" (click)="toggleSort(c.key)">
                  {{ c.label }}<span aria-hidden="true" class="w-2">{{ sort().key === c.key ? (sort().dir === 'asc' ? '↑' : '↓') : '' }}</span>
                </button>
              </th>
            }
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          @for (o of view().rows; track o.id) {
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <td class="px-3 py-2 font-mono text-xs">{{ o.id }}</td>
              <td class="px-3 py-2 whitespace-nowrap">{{ date(o.date) }}</td>
              <td class="px-3 py-2">{{ o.customer }}</td>
              <td class="hidden px-3 py-2 md:table-cell">{{ o.region }}</td>
              <td class="hidden px-3 py-2 lg:table-cell">{{ o.channel }}</td>
              <td class="hidden px-3 py-2 sm:table-cell">{{ o.product }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ money(o.amount) }}</td>
              <td class="px-3 py-2"><span class="badge" [class]="'status-' + o.status">{{ o.status }}</span></td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8" class="px-3 py-10 text-center">
                <p class="empty">No orders match “{{ query() }}”.</p>
                <button type="button" class="btn-ghost mt-2" (click)="clear()">Clear search</button>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (view().pages > 1) {
      <nav class="mt-3 flex items-center justify-end gap-2 text-sm" aria-label="Pagination">
        <button type="button" class="btn-ghost" (click)="page.set(view().page - 1)" [disabled]="view().page === 1">Previous</button>
        <span class="tabular-nums" data-testid="page-info">Page {{ view().page }} of {{ view().pages }}</span>
        <button type="button" class="btn-ghost" (click)="page.set(view().page + 1)" [disabled]="view().page === view().pages">Next</button>
      </nav>
    }
  `,
})
export class OrdersTable {
  readonly orders = input.required<Order[]>();
  readonly pageSize = input(10);

  protected readonly columns = COLUMNS;
  protected readonly statuses = STATUSES;
  protected readonly money = money2;
  protected readonly date = (d: string) => shortDate(d, true);

  readonly query = signal('');
  readonly status = signal<Status | 'all'>('all');
  readonly sort = signal<Sort>({ key: 'date', dir: 'desc' });
  /** linkedSignal: any change to data, search, status or sort resets it to page 1. */
  readonly page = linkedSignal({
    source: () => [this.orders(), this.query(), this.status(), this.sort()],
    computation: () => 1,
  });

  readonly filtered = computed(() => sortOrders(searchOrders(this.orders(), this.query(), this.status()), this.sort()));
  protected readonly view = computed(() => paginate(this.filtered(), this.page(), this.pageSize()));

  protected toggleSort(key: SortKey) {
    this.sort.update((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'amount' || key === 'date' ? 'desc' : 'asc' }));
  }

  protected ariaSort(key: SortKey) {
    const s = this.sort();
    return s.key === key ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  }

  protected clear() {
    this.query.set('');
    this.status.set('all');
  }

  protected exportCsv() {
    const blob = new Blob([toCsv(this.filtered())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orders.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
}
