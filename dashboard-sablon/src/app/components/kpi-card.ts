import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { signedPct } from '../lib/format';

@Component({
  selector: 'app-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="card flex h-full flex-col gap-2" [attr.aria-label]="label()">
      <h3 class="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">{{ label() }}</h3>
      <p class="text-2xl font-semibold tabular-nums" data-testid="kpi-value">{{ value() }}</p>
      <div class="mt-auto flex min-h-7 items-end justify-between gap-2">
        <span class="badge" [class]="tone()" data-testid="kpi-delta">
          <span aria-hidden="true">{{ arrow() }}</span> {{ deltaText() }}
          <span class="sr-only">compared with the previous period</span>
        </span>
        @if (path(); as d) {
          <svg viewBox="0 0 100 28" class="h-7 w-24 text-indigo-500" aria-hidden="true" preserveAspectRatio="none">
            <path [attr.d]="d" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" />
          </svg>
        }
      </div>
    </article>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly delta = input<number | null>(0);
  /** true when going up is bad (e.g. refund rate). */
  readonly invert = input(false);
  readonly spark = input<number[]>([]);

  protected readonly deltaText = computed(() => signedPct(this.delta()));
  protected readonly arrow = computed(() => {
    const d = this.delta();
    return d === null || d === 0 ? '•' : d > 0 ? '▲' : '▼';
  });
  protected readonly tone = computed(() => {
    const d = this.delta();
    if (d === null || Math.abs(d) < 0.0005) return 'badge-neutral';
    return d > 0 !== this.invert() ? 'badge-up' : 'badge-down';
  });
  protected readonly path = computed(() => {
    const v = this.spark();
    if (v.length < 2) return null;
    const max = Math.max(...v);
    const min = Math.min(...v);
    const span = max - min || 1;
    return v
      .map((y, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * 100).toFixed(1)},${(26 - ((y - min) / span) * 24).toFixed(1)}`)
      .join(' ');
  });
}
