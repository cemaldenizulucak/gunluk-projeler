import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MonthPoint, monthLabel } from '../lib/ledger';
import { Currency, money } from '../lib/format';

const W = 320;
const H = 160;
const PAD_B = 22;
const PAD_T = 8;

/** Income vs. expense for the last six months as grouped SVG bars. Clicking a month selects it. */
@Component({
  selector: 'app-month-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" class="h-44 w-full" role="img" [attr.aria-label]="label()">
      @for (g of groups(); track g.key) {
        <g class="cursor-pointer" (click)="pick.emit(g.key)">
          <rect [attr.x]="g.x - 4" [attr.y]="PAD_T" [attr.width]="g.w * 2 + 10" [attr.height]="H - PAD_T - PAD_B + 16" rx="6"
            [class]="g.key === selected() ? 'fill-indigo-500/10' : 'fill-transparent'" />
          <rect [attr.x]="g.x" [attr.y]="g.iy" [attr.width]="g.w" [attr.height]="g.ih" rx="2" class="fill-emerald-500">
            <title>{{ g.title }} income: {{ money(g.income, currency()) }}</title>
          </rect>
          <rect [attr.x]="g.x + g.w + 2" [attr.y]="g.ey" [attr.width]="g.w" [attr.height]="g.eh" rx="2" class="fill-rose-500">
            <title>{{ g.title }} expenses: {{ money(g.expense, currency()) }}</title>
          </rect>
          <text [attr.x]="g.x + g.w + 1" [attr.y]="H - 6" text-anchor="middle"
            class="text-[10px]" [class]="g.key === selected() ? 'fill-indigo-600 font-semibold dark:fill-indigo-300' : 'fill-slate-500 dark:fill-slate-400'">{{ g.short }}</text>
        </g>
      }
      <line x1="0" [attr.x2]="W" [attr.y1]="H - PAD_B" [attr.y2]="H - PAD_B" class="stroke-slate-200 dark:stroke-slate-700" />
    </svg>
    <div class="mt-1 flex gap-4 text-xs text-slate-600 dark:text-slate-400">
      <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-emerald-500"></span>Income</span>
      <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-rose-500"></span>Expenses</span>
    </div>
  `,
})
export class MonthBars {
  protected readonly W = W;
  protected readonly H = H;
  protected readonly PAD_T = PAD_T;
  protected readonly PAD_B = PAD_B;
  readonly points = input.required<MonthPoint[]>();
  readonly selected = input<string>('');
  readonly currency = input<Currency>('USD');
  readonly pick = output<string>();
  protected readonly money = money;

  protected readonly groups = computed(() => {
    const pts = this.points();
    const max = Math.max(1, ...pts.flatMap((p) => [p.income, p.expense]));
    const slot = W / pts.length;
    const w = Math.min(16, slot / 2 - 6);
    const plot = H - PAD_T - PAD_B;
    const h = (v: number) => (v / max) * plot;
    return pts.map((p, i) => {
      const x = i * slot + slot / 2 - w - 1;
      return {
        ...p,
        x,
        w,
        ih: h(p.income),
        iy: H - PAD_B - h(p.income),
        eh: h(p.expense),
        ey: H - PAD_B - h(p.expense),
        short: monthLabel(p.key, 'short'),
        title: monthLabel(p.key),
      };
    });
  });

  protected readonly label = computed(
    () =>
      'Income and expenses, last 6 months: ' +
      this.points()
        .map((p) => `${monthLabel(p.key)} income ${money(p.income, this.currency(), 0)}, expenses ${money(p.expense, this.currency(), 0)}`)
        .join('; '),
  );
}
