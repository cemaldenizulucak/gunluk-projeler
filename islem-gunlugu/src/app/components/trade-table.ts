import { Component, computed, inject, linkedSignal, output, signal } from '@angular/core';
import { netOf, riskOf, type Trade } from '../engine/trade';
import { dayText, money, plain, rText, timeText, tone } from '../format';
import { JournalStore } from '../journal-store';

type SortKey = 'date' | 'symbol' | 'net' | 'r';
const PAGE = 50;

@Component({
  selector: 'app-trade-table',
  template: `
    <section class="panel" aria-label="Trades">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="title num" aria-live="polite">
          {{ rows().length }} {{ rows().length === 1 ? 'trade' : 'trades' }}
        </h2>
        <div class="flex flex-wrap gap-2">
          @if (selected().size) {
            <button type="button" class="btn text-loss" (click)="removeSelected()">
              Delete {{ selected().size }}
            </button>
          }
          <input
            class="field w-56"
            type="search"
            placeholder="Search symbol, tag or note"
            aria-label="Search trades"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
      </div>
      @if (rows().length) {
        <div class="mt-3 overflow-x-auto">
          <table class="num w-full text-sm">
            <thead class="text-left text-muted">
              <tr class="border-b border-line *:py-2 *:pr-2 sm:*:pr-4 *:font-medium">
                <th scope="col" class="w-8">
                  <input
                    type="checkbox"
                    class="size-4 align-middle accent-ink"
                    aria-label="Select all listed trades"
                    [checked]="allSelected()"
                    (change)="toggleAll()"
                  />
                </th>
                @for (c of columns; track c.id) {
                  <th scope="col" [class]="c.class" [attr.aria-sort]="sortOf(c.id)">
                    <button type="button" class="font-medium hover:text-ink" (click)="sortBy(c.id)">
                      {{ c.label }}
                      <span aria-hidden="true">{{
                        sort().key === c.id ? (sort().down ? '↓' : '↑') : ''
                      }}</span>
                    </button>
                  </th>
                }
                <th scope="col" class="max-lg:hidden">Size, entry and exit</th>
                <th scope="col" class="max-md:hidden">Tags and note</th>
              </tr>
            </thead>
            <tbody>
              @for (row of visible(); track row.trade.id) {
                <tr
                  class="border-b border-line last:border-0 *:py-2 *:pr-2 sm:*:pr-4 hover:bg-hover"
                >
                  <td>
                    <input
                      type="checkbox"
                      class="size-4 align-middle accent-ink"
                      [attr.aria-label]="'Select ' + row.name"
                      [checked]="selected().has(row.trade.id)"
                      (change)="toggle(row.trade.id)"
                    />
                  </td>
                  <td class="whitespace-nowrap">
                    {{ row.day }}<span class="max-sm:hidden">{{ row.time }}</span>
                  </td>
                  <td class="whitespace-nowrap">
                    <button
                      type="button"
                      class="link"
                      [attr.aria-label]="'Edit ' + row.name"
                      (click)="edit.emit(row.trade)"
                    >
                      {{ row.trade.symbol }}
                    </button>
                    <span class="text-muted max-sm:block sm:ml-1.5">{{ row.trade.side }}</span>
                  </td>
                  <td class="text-right font-medium" [class]="tone(row.net)">
                    {{ row.net === null ? 'open' : cash(row.net) }}
                  </td>
                  <td class="text-right">{{ r(row.r) }}</td>
                  <td class="whitespace-nowrap text-muted max-lg:hidden">{{ row.prices }}</td>
                  <td class="max-md:hidden">
                    @for (t of row.trade.tags; track t) {
                      <span
                        class="mr-1 inline-block rounded border border-line px-1.5 text-xs leading-5"
                        >{{ t }}</span
                      >
                    }
                    <span class="text-muted">{{ row.trade.note }}</span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (rows().length > limit()) {
          <button type="button" class="btn mt-4 w-full" (click)="limit.set(limit() + page)">
            Show {{ next() }} more
          </button>
        }
      } @else {
        <p class="hint py-12 text-center">No trades match “{{ query() }}”.</p>
      }
    </section>
  `,
})
export class TradeTable {
  private readonly store = inject(JournalStore);
  readonly edit = output<Trade>();
  readonly query = signal('');
  readonly sort = signal<{ key: SortKey; down: boolean }>({ key: 'date', down: true });
  readonly page = PAGE;
  readonly tone = tone;
  readonly r = rText;
  readonly columns: { id: SortKey; label: string; class: string }[] = [
    { id: 'date', label: 'Closed', class: '' },
    { id: 'symbol', label: 'Symbol', class: '' },
    { id: 'net', label: 'Net', class: 'text-right' },
    { id: 'r', label: 'R', class: 'text-right' },
  ];

  readonly rows = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = this.store
      .filtered()
      .filter((t) => {
        const text = `${t.symbol} ${t.side} ${t.tags.join(' ')} ${t.note}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .map((trade) => {
        const net = trade.exit === null ? null : netOf(trade, trade.exit);
        const risk = riskOf(trade);

        return {
          trade,
          net,
          r: net !== null && risk ? net / risk : null,
          day: trade.closedAt ? dayText(trade.closedAt) : 'Open',
          time: trade.closedAt ? `, ${trade.closedAt.slice(11)}` : '',
          name: `${trade.symbol} ${trade.side}, ${timeText(trade.openedAt)}`,
          prices: `${plain(trade.qty)} at ${plain(trade.entry)}${trade.exit === null ? '' : ` → ${plain(trade.exit)}`}`,
        };
      });
    const { key, down } = this.sort();
    const sign = down ? -1 : 1;
    // Open trades sort as the newest. Trades without a value stay at the end in both directions.
    const time = (t: Trade) => t.closedAt ?? `9${t.openedAt}`;
    return rows.sort((a, b) => {
      if (key === 'date') return sign * time(a.trade).localeCompare(time(b.trade));
      if (key === 'symbol') return sign * a.trade.symbol.localeCompare(b.trade.symbol);
      const [x, y] = [a[key], b[key]];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return sign * (x - y);
    });
  });

  /** Back to one page whenever the list changes shape. */
  readonly limit = linkedSignal({
    source: () => [this.query(), this.store.filters()],
    computation: () => PAGE,
  });
  readonly visible = computed(() => this.rows().slice(0, this.limit()));
  readonly next = computed(() => Math.min(PAGE, this.rows().length - this.limit()));

  private readonly picked = signal<ReadonlySet<string>>(new Set());
  /** Only what is listed can be selected, so "Delete 3" never removes something out of sight. */
  readonly selected = computed(() => {
    const picked = this.picked();
    return new Set(this.visible().flatMap((r) => (picked.has(r.trade.id) ? [r.trade.id] : [])));
  });
  readonly allSelected = computed(() => this.selected().size === this.visible().length);

  cash(value: number) {
    return money(value, this.store.currency(), true);
  }
  sortOf(key: SortKey) {
    const s = this.sort();
    return s.key === key ? (s.down ? 'descending' : 'ascending') : null;
  }
  sortBy(key: SortKey) {
    this.sort.update((s) => ({ key, down: s.key === key ? !s.down : key !== 'symbol' }));
  }
  toggle(id: string) {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.picked.set(next);
  }
  toggleAll() {
    this.picked.set(new Set(this.allSelected() ? [] : this.visible().map((r) => r.trade.id)));
  }
  removeSelected() {
    this.store.remove(this.selected());
    this.picked.set(new Set());
  }
}
