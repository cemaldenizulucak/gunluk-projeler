import { Component, computed, effect, inject, signal } from '@angular/core';
import { ConverterStore } from '../converter.store';
import { formatRate } from '../lib/money';
import { RANGES, formatDay, geometry, nearestIndex } from '../lib/series';

const W = 640;
const H = 220;

@Component({
  selector: 'app-history-chart',
  template: `
    <section class="card" aria-labelledby="history-title">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="history-title" class="card-title !mb-0">{{ s.from() }} → {{ s.to() }} history</h2>
        <div
          class="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label="Time range"
        >
          @for (r of ranges; track r.id) {
            <button
              type="button"
              class="tab"
              [class.tab-on]="s.range() === r.id"
              [attr.aria-pressed]="s.range() === r.id"
              (click)="s.range.set(r.id)"
            >
              {{ r.label }}
            </button>
          }
        </div>
      </div>

      @if (s.from() === s.to()) {
        <p
          class="grid h-56 place-items-center rounded-lg bg-slate-50 text-sm text-slate-500 dark:bg-slate-800/50 dark:text-slate-400"
          data-testid="chart-same"
        >
          Pick two different currencies to see how the rate moved.
        </p>
      } @else if (s.history.status() === 'error') {
        <div
          class="grid h-56 place-items-center rounded-lg bg-rose-50 p-4 text-center text-sm text-rose-900 dark:bg-rose-500/10 dark:text-rose-200"
          role="alert"
          data-testid="chart-error"
        >
          <div>
            <p>{{ s.history.error()?.message }}</p>
            <button type="button" class="btn mt-3" (click)="s.history.reload()">Retry</button>
          </div>
        </div>
      } @else if (s.history.isLoading() && points().length === 0) {
        <div
          class="h-56 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
          aria-label="Loading history"
          data-testid="chart-loading"
        ></div>
      } @else if (points().length < 2) {
        <p
          class="grid h-56 place-items-center rounded-lg bg-slate-50 text-sm text-slate-500 dark:bg-slate-800/50 dark:text-slate-400"
          data-testid="chart-empty"
        >
          Not enough data for this range yet.
        </p>
      } @else {
        <div class="relative" [class.opacity-60]="s.history.isLoading()">
          <div class="relative">
            <div
              class="pointer-events-none absolute inset-y-0 right-0 z-10 text-[11px] tabular-nums text-slate-400"
            >
              @for (t of geo().ticks; track $index) {
                <span
                  class="absolute right-1 rounded bg-white/80 px-1 dark:bg-slate-900/80"
                  [style.transform]="$first ? null : 'translateY(-100%)'"
                  [style.top.%]="(t.y / h) * 100"
                  >{{ fmt(t.value) }}</span
                >
              }
            </div>
            <svg
              [attr.viewBox]="'0 0 ' + w + ' ' + h"
              preserveAspectRatio="none"
              class="block h-56 w-full touch-none rounded-lg focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
              tabindex="0"
              role="img"
              [attr.aria-label]="summary()"
              aria-describedby="chart-help"
              data-testid="chart"
              (pointermove)="hover($event)"
              (pointerleave)="active.set(-1)"
              (keydown)="key($event)"
              (blur)="active.set(-1)"
            >
              <defs>
                <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0%"
                    [attr.stop-color]="up() ? '#10b981' : '#f43f5e'"
                    stop-opacity="0.28"
                  />
                  <stop
                    offset="100%"
                    [attr.stop-color]="up() ? '#10b981' : '#f43f5e'"
                    stop-opacity="0"
                  />
                </linearGradient>
              </defs>
              @for (t of geo().ticks; track $index) {
                <line
                  x1="0"
                  [attr.x2]="w"
                  [attr.y1]="t.y"
                  [attr.y2]="t.y"
                  class="stroke-slate-200 dark:stroke-slate-800"
                  vector-effect="non-scaling-stroke"
                />
              }
              <path [attr.d]="geo().area" fill="url(#fill)" />
              <path
                [attr.d]="geo().line"
                fill="none"
                [attr.stroke]="up() ? '#10b981' : '#f43f5e'"
                stroke-width="2"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
                data-testid="chart-line"
              />
              @if (activePoint(); as p) {
                <line
                  [attr.x1]="p.x"
                  [attr.x2]="p.x"
                  y1="0"
                  [attr.y2]="h"
                  class="stroke-slate-400"
                  stroke-dasharray="3 3"
                  vector-effect="non-scaling-stroke"
                />
              }
            </svg>
          </div>
          @if (activePoint(); as p) {
            <div
              class="pointer-events-none absolute top-2 z-20 -translate-x-1/2 rounded-lg bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow-lg dark:bg-white dark:text-slate-900"
              [style.left.%]="clamp((p.x / w) * 100)"
              data-testid="tooltip"
            >
              <span class="font-semibold tabular-nums">{{ fmt(p.rate) }}</span> ·
              {{ dayLong(p.date) }}
            </div>
          }
          <div class="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>{{ dayLong(points()[0].date) }}</span>
            <span>{{ dayLong(points()[points().length - 1].date) }}</span>
          </div>
        </div>
        <p id="chart-help" class="sr-only" aria-live="polite">{{ activeText() }}</p>

        @if (s.stats(); as st) {
          <dl class="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" data-testid="stats">
            <div class="stat">
              <dt>Change</dt>
              <dd
                [class.text-emerald-600]="st.change >= 0"
                [class.text-rose-600]="st.change < 0"
                data-testid="change"
              >
                {{ st.changePct >= 0 ? '+' : '' }}{{ st.changePct.toFixed(2) }}%
              </dd>
            </div>
            <div class="stat">
              <dt>Low</dt>
              <dd>
                {{ fmt(st.min.rate) }}
                <span class="text-xs font-normal text-slate-500">{{ dayShort(st.min.date) }}</span>
              </dd>
            </div>
            <div class="stat">
              <dt>High</dt>
              <dd>
                {{ fmt(st.max.rate) }}
                <span class="text-xs font-normal text-slate-500">{{ dayShort(st.max.date) }}</span>
              </dd>
            </div>
            <div class="stat">
              <dt>Days</dt>
              <dd>{{ points().length }}</dd>
            </div>
          </dl>
        }
        <p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Hover or focus the chart and use ← → to read daily rates.
        </p>
      }
    </section>
  `,
})
export class HistoryChart {
  protected readonly s = inject(ConverterStore);
  protected readonly ranges = RANGES;
  protected readonly w = W;
  protected readonly h = H;
  protected readonly fmt = formatRate;
  protected readonly dayShort = (d: string) => formatDay(d);
  protected readonly dayLong = (d: string) => formatDay(d, true);
  protected readonly active = signal(-1);

  protected readonly points = this.s.points;
  protected readonly geo = computed(() => geometry(this.points(), W, H, 10));
  protected readonly up = computed(() => (this.s.stats()?.change ?? 0) >= 0);
  protected readonly activePoint = computed(() => {
    const i = this.active();
    const p = this.points()[i];
    return p ? { ...p, x: this.geo().xs[i] } : null;
  });
  protected readonly activeText = computed(() => {
    const p = this.activePoint();
    return p
      ? `${formatDay(p.date, true)}: 1 ${this.s.from()} = ${formatRate(p.rate)} ${this.s.to()}`
      : '';
  });
  protected readonly summary = computed(() => {
    const st = this.s.stats();
    if (!st) return 'Rate history';
    const dir = st.change >= 0 ? 'up' : 'down';
    return `${this.s.from()} to ${this.s.to()} over ${this.points().length} days: ${dir} ${Math.abs(st.changePct).toFixed(2)}%, low ${formatRate(st.min.rate)}, high ${formatRate(st.max.rate)}.`;
  });

  constructor() {
    // New pair or range: the old cursor index means nothing on the new line.
    effect(() => {
      this.points();
      this.active.set(-1);
    });
  }

  protected clamp(pct: number): number {
    return Math.min(88, Math.max(12, pct));
  }

  hover(e: PointerEvent): void {
    const svg = e.currentTarget as SVGElement;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return;
    this.active.set(nearestIndex(this.geo().xs, ((e.clientX - rect.left) / rect.width) * W));
  }

  key(e: KeyboardEvent): void {
    const n = this.points().length;
    if (n === 0) return;
    const i = this.active();
    const next =
      e.key === 'ArrowLeft'
        ? i <= 0
          ? 0
          : i - 1
        : e.key === 'ArrowRight'
          ? i < 0
            ? n - 1
            : Math.min(n - 1, i + 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    this.active.set(next);
  }
}
