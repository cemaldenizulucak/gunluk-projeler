import { Component, computed, inject, output, signal } from '@angular/core';
import { dailyNet } from '../engine/stats';
import { addDays, weekday } from '../engine/trade';
import { dayText, money, monthText } from '../format';
import { JournalStore } from '../journal-store';

const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

@Component({
  selector: 'app-month-calendar',
  template: `
    <section class="panel h-full" aria-label="Result by day">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="title">{{ title() }}</h2>
          <p class="hint num">{{ total() }}</p>
        </div>
        <div class="flex gap-1">
          <button
            type="button"
            class="btn w-9 px-0"
            aria-label="Previous month"
            [disabled]="month() <= first()"
            (click)="go(-1)"
          >
            ‹
          </button>
          <button
            type="button"
            class="btn w-9 px-0"
            aria-label="Next month"
            [disabled]="month() >= last()"
            (click)="go(1)"
          >
            ›
          </button>
        </div>
      </div>
      <div class="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-muted" aria-hidden="true">
        @for (d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; track d) {
          <span>{{ d }}</span>
        }
      </div>
      <div class="num mt-1 grid grid-cols-7 gap-1">
        @for (d of cells(); track d.day) {
          @if (d.count) {
            <button
              type="button"
              class="flex h-12 flex-col items-start justify-between overflow-hidden rounded-md p-1 text-left hover:ring-2 hover:ring-ink sm:p-1.5"
              [style.grid-column-start]="d.column"
              [style.background]="d.color"
              [attr.aria-label]="d.label"
              (click)="pick.emit(d.day)"
            >
              <span class="text-xs">{{ d.number }}</span>
              <span class="text-xs font-semibold">{{ d.short }}</span>
            </button>
          } @else {
            <span
              class="h-12 rounded-md bg-hover p-1 text-xs text-muted sm:p-1.5"
              [style.grid-column-start]="d.column"
              >{{ d.number }}</span
            >
          }
        }
      </div>
    </section>
  `,
})
export class MonthCalendar {
  private readonly store = inject(JournalStore);
  readonly pick = output<string>();
  private readonly days = computed(() => dailyNet(this.store.closed()));
  readonly first = computed(() => this.store.closed()[0]?.closedAt.slice(0, 7) ?? '');
  readonly last = computed(() => this.store.closed().at(-1)?.closedAt.slice(0, 7) ?? '');
  private readonly chosen = signal('');

  /** The chosen month, as long as the filters still leave it inside the range. */
  readonly month = computed(() => {
    const m = this.chosen();
    return m && m >= this.first() && m <= this.last() ? m : this.last();
  });
  readonly title = computed(() => monthText(this.month()));

  private readonly inMonth = computed(() =>
    [...this.days()].filter(([day]) => day.startsWith(this.month())),
  );
  readonly total = computed(() => {
    const days = this.inMonth();
    const net = days.reduce((n, [, d]) => n + d.net, 0);
    const up = days.filter(([, d]) => d.net > 0).length;
    return `${money(net, this.store.currency(), true)}, ${up} of ${days.length} days up`;
  });

  readonly cells = computed(() => {
    const strongest = Math.max(1e-9, ...[...this.days().values()].map((d) => Math.abs(d.net)));
    const out = [];
    for (let day = `${this.month()}-01`; day.startsWith(this.month()); day = addDays(day, 1)) {
      const { net, count } = this.days().get(day) ?? { net: 0, count: 0 };
      const strength = net ? 14 + Math.round((Math.abs(net) / strongest) * 36) : 0;
      out.push({
        day,
        number: Number(day.slice(8)),
        column: day.endsWith('-01') ? weekday(day) + 1 : null,
        count,
        short: new Intl.NumberFormat('en-US', {
          notation: 'compact',
          maximumSignificantDigits: 2,
          signDisplay: 'exceptZero',
        })
          .format(net)
          .replace('-', '−'),
        color: `color-mix(in oklab, var(${net < 0 ? '--loss' : '--gain'}) ${strength}%, var(--hover))`,
        label: `${dayText(day)}: ${money(net, this.store.currency(), true)}, ${count} ${count === 1 ? 'trade' : 'trades'}. Show them.`,
      });
    }
    return out;
  });

  go(by: number) {
    this.chosen.set(shift(this.month(), by));
  }
}
