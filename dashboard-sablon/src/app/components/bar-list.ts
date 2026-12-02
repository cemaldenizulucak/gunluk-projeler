import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Slice } from '../lib/metrics';
import { money, pct } from '../lib/format';

@Component({
  selector: 'app-bar-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (slices().length) {
      <ul class="space-y-3">
        @for (s of slices(); track s.key) {
          <li>
            <div class="mb-1 flex justify-between gap-2 text-sm">
              <span class="truncate">{{ s.key }}</span>
              <span class="tabular-nums text-slate-500 dark:text-slate-400">{{ money(s.value) }} · {{ pct(s.share) }}</span>
            </div>
            <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="presentation">
              <div class="h-2 rounded-full bg-indigo-500" [style.width.%]="(s.value / slices()[0].value) * 100"></div>
            </div>
          </li>
        }
      </ul>
    } @else {
      <p class="empty">No paid orders for these filters.</p>
    }
  `,
})
export class BarList {
  readonly slices = input.required<Slice[]>();
  protected readonly money = money;
  protected readonly pct = pct;
}
