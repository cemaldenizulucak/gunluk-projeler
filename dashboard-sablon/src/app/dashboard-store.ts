import { Injectable, computed, effect, signal } from '@angular/core';
import { CHANNELS, DATA_END, Order, REGIONS, generateOrders } from './lib/data';
import { Filters, RANGES, applyFilters, inRange, kpis, pctChange, periodFor, revenueBy, revenueSeries } from './lib/metrics';

export const FILTERS_KEY = 'dashboard-sablon:filters';
export const THEME_KEY = 'dashboard-sablon:theme';
export const DEFAULT_FILTERS: Filters = { range: '30d', region: 'all', channel: 'all' };

/** Reads saved filters and drops anything that is not a known value. */
export function loadFilters(raw: string | null): Filters {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Filters>) : {};
    return {
      range: RANGES.some((r) => r.key === v.range) ? v.range! : DEFAULT_FILTERS.range,
      region: v.region && (REGIONS as readonly string[]).includes(v.region) ? v.region : 'all',
      channel: v.channel && (CHANNELS as readonly string[]).includes(v.channel) ? v.channel : 'all',
    };
  } catch {
    return { ...DEFAULT_FILTERS };
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked (private mode): the dashboard still works, it just forgets */
  }
}

/**
 * Single source of truth for the dashboard. Filters are writable signals;
 * every number on screen is a `computed` derived from them, so one change
 * recalculates exactly what depends on it and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class DashboardStore {
  readonly orders: Order[] = generateOrders();
  readonly end = DATA_END;

  readonly filters = signal<Filters>(loadFilters(read(FILTERS_KEY)));
  readonly dark = signal<boolean>(this.initialDark());

  readonly period = computed(() => periodFor(this.filters().range, this.end));
  private readonly scoped = computed(() => applyFilters(this.orders, this.filters()));

  readonly current = computed(() => {
    const p = this.period();
    return this.scoped().filter((o) => inRange(o, p.start, p.end));
  });
  readonly previous = computed(() => {
    const p = this.period();
    return this.scoped().filter((o) => inRange(o, p.prevStart, p.prevEnd));
  });

  readonly kpi = computed(() => kpis(this.current()));
  readonly prevKpi = computed(() => kpis(this.previous()));
  readonly deltas = computed(() => {
    const c = this.kpi();
    const p = this.prevKpi();
    return {
      revenue: pctChange(c.revenue, p.revenue),
      orders: pctChange(c.orders, p.orders),
      aov: pctChange(c.aov, p.aov),
      refundRate: pctChange(c.refundRate, p.refundRate),
    };
  });

  readonly series = computed(() => {
    const p = this.period();
    return revenueSeries(this.current(), p.start, p.end);
  });
  readonly prevSeries = computed(() => {
    const p = this.period();
    return revenueSeries(this.previous(), p.prevStart, p.prevEnd);
  });
  readonly byChannel = computed(() => revenueBy(this.current(), 'channel'));
  readonly byRegion = computed(() => revenueBy(this.current(), 'region'));
  readonly byProduct = computed(() => revenueBy(this.current(), 'product'));

  constructor() {
    effect(() => write(FILTERS_KEY, JSON.stringify(this.filters())));
    effect(() => {
      const dark = this.dark();
      document.documentElement.classList.toggle('dark', dark);
      write(THEME_KEY, dark ? 'dark' : 'light');
    });
  }

  set<K extends keyof Filters>(key: K, value: Filters[K]) {
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  reset() {
    this.filters.set({ ...DEFAULT_FILTERS });
  }

  private initialDark(): boolean {
    const saved = read(THEME_KEY);
    if (saved) return saved === 'dark';
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  }
}
