import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Slice } from '../lib/metrics';
import { money, pct } from '../lib/format';

const COLORS = ['#6366f1', '#14b8a6', '#f59e0b', '#ec4899', '#64748b'];
const R = 15.915; // circumference ≈ 100, so dash lengths are percentages

@Component({
  selector: 'app-donut-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (arcs().length) {
      <div class="flex flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
        <svg viewBox="0 0 42 42" class="size-36 shrink-0 -rotate-90" role="img" [attr.aria-label]="label()">
          <circle cx="21" cy="21" [attr.r]="R" fill="none" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="6" />
          @for (a of arcs(); track a.key) {
            <circle cx="21" cy="21" [attr.r]="R" fill="none" [attr.stroke]="a.color" stroke-width="6"
              [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset" />
          }
        </svg>
        <ul class="w-full space-y-1.5 text-sm">
          @for (a of arcs(); track a.key) {
            <li class="flex items-center gap-2">
              <span class="size-2.5 shrink-0 rounded-sm" [style.background]="a.color" aria-hidden="true"></span>
              <span class="flex-1 truncate">{{ a.key }}</span>
              <span class="tabular-nums text-slate-500 dark:text-slate-400" [title]="money(a.value)">{{ pct(a.share) }}</span>
            </li>
          }
        </ul>
      </div>
    } @else {
      <p class="empty">No paid orders for these filters.</p>
    }
  `,
})
export class DonutChart {
  protected readonly R = R;
  readonly slices = input.required<Slice[]>();
  protected readonly money = money;
  protected readonly pct = pct;

  protected readonly arcs = computed(() => {
    let acc = 0;
    return this.slices().map((s, i) => {
      const len = s.share * 100;
      const arc = { ...s, color: COLORS[i % COLORS.length], dash: `${len} ${100 - len}`, offset: -acc };
      acc += len;
      return arc;
    });
  });

  protected readonly label = computed(
    () => 'Revenue share: ' + this.slices().map((s) => `${s.key} ${pct(s.share)}`).join(', '),
  );
}
