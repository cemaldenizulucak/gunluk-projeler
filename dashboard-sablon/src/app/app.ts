import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DashboardStore } from './dashboard-store';
import { CHANNELS, Channel, REGIONS, Region } from './lib/data';
import { RANGES, RangeKey } from './lib/metrics';
import { int, money, money2, pct, shortDate } from './lib/format';
import { KpiCard } from './components/kpi-card';
import { LineChart } from './components/line-chart';
import { BarList } from './components/bar-list';
import { DonutChart } from './components/donut-chart';
import { OrdersTable } from './components/orders-table';

@Component({
  selector: 'app-root',
  imports: [KpiCard, LineChart, BarList, DonutChart, OrdersTable],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class App {
  protected readonly store = inject(DashboardStore);
  protected readonly ranges = RANGES;
  protected readonly regions = REGIONS;
  protected readonly channels = CHANNELS;

  protected readonly cards = computed(() => {
    const k = this.store.kpi();
    const d = this.store.deltas();
    const spark = this.store.series().map((p) => p.value);
    return [
      { label: 'Revenue', value: money(k.revenue), delta: d.revenue, invert: false, spark },
      { label: 'Orders', value: int(k.orders), delta: d.orders, invert: false, spark: [] as number[] },
      { label: 'Avg. order value', value: money2(k.aov), delta: d.aov, invert: false, spark: [] as number[] },
      { label: 'Refund rate', value: pct(k.refundRate), delta: d.refundRate, invert: true, spark: [] as number[] },
    ];
  });

  protected readonly periodLabel = computed(() => {
    const p = this.store.period();
    return `${shortDate(p.start, true)} – ${shortDate(p.end, true)}`;
  });

  protected readonly filtered = computed(() => {
    const f = this.store.filters();
    return f.region !== 'all' || f.channel !== 'all';
  });

  protected setRange(key: RangeKey) {
    this.store.set('range', key);
  }
  protected setRegion(v: string) {
    this.store.set('region', v as Region | 'all');
  }
  protected setChannel(v: string) {
    this.store.set('channel', v as Channel | 'all');
  }

  /** Keyboard shortcuts: 1-4 pick the period, T toggles the theme (ignored while typing). */
  protected shortcut(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) return;
    const i = Number(e.key) - 1;
    if (i >= 0 && i < RANGES.length) this.setRange(RANGES[i].key);
    else if (e.key.toLowerCase() === 't') this.store.dark.update((d) => !d);
  }
}
