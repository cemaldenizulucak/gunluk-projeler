import { Component, computed, input, signal } from '@angular/core';
import { Schedule, byYear, toCsv } from '../../lib/loan';
import { Currency } from '../../lib/state';
import { money, monthLabel } from '../../lib/format';

@Component({
  selector: 'app-schedule-table',
  templateUrl: './schedule-table.html',
})
export class ScheduleTable {
  readonly plan = input.required<Schedule>();
  readonly currency = input.required<Currency>();

  readonly years = computed(() => byYear(this.plan().rows));
  readonly open = signal<ReadonlySet<number>>(new Set());
  readonly allOpen = computed(() => this.years().every((y) => this.open().has(y.year)));
  readonly hasExtra = computed(() => this.plan().totalExtra > 0);

  readonly m = (v: number) => money(v, this.currency());
  readonly monthLabel = monthLabel;

  toggle(year: number): void {
    this.open.update((s) => {
      const next = new Set(s);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  }

  toggleAll(): void {
    this.open.set(this.allOpen() ? new Set() : new Set(this.years().map((y) => y.year)));
  }

  exportCsv(): void {
    const blob = new Blob([toCsv(this.plan().rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amortization-schedule.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
