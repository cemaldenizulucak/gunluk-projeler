import { Component, computed, input, signal } from '@angular/core';
import { Schedule } from '../../lib/loan';
import { ChartBox, compact, niceTicks, path, points, scales } from '../../lib/chart';
import { Currency } from '../../lib/state';
import { money, monthLabel } from '../../lib/format';
import { addMonths } from '../../lib/loan';

@Component({
  selector: 'app-balance-chart',
  templateUrl: './balance-chart.html',
})
export class BalanceChart {
  readonly principal = input.required<number>();
  readonly base = input.required<Schedule>();
  readonly plan = input.required<Schedule>();
  readonly startMonth = input.required<string>();
  readonly currency = input.required<Currency>();
  readonly compare = input(false);

  readonly box: ChartBox = {
    width: 640,
    height: 260,
    pad: { top: 12, right: 12, bottom: 28, left: 52 },
  };
  /** Payment number under the cursor (null = none). */
  readonly cursor = signal<number | null>(null);

  private readonly basePts = computed(() => points(this.principal(), this.base().rows));
  private readonly planPts = computed(() => points(this.principal(), this.plan().rows));
  private readonly maxN = computed(() => this.base().months);
  private readonly maxY = computed(() => {
    const ticks = niceTicks(Math.max(this.principal(), this.base().totalInterest));
    return ticks.at(-1) ?? 0;
  });
  readonly yTicks = computed(() =>
    niceTicks(Math.max(this.principal(), this.base().totalInterest)),
  );
  private readonly s = computed(() => scales(this.box, this.maxN(), this.maxY()));

  readonly planBalance = computed(() => path(this.planPts(), 'balance', this.s().x, this.s().y));
  readonly planInterest = computed(() =>
    path(this.planPts(), 'cumInterest', this.s().x, this.s().y),
  );
  readonly baseBalance = computed(() => path(this.basePts(), 'balance', this.s().x, this.s().y));
  readonly baseInterest = computed(() =>
    path(this.basePts(), 'cumInterest', this.s().x, this.s().y),
  );

  readonly xTicks = computed(() => {
    const n = this.maxN();
    const years = Math.ceil(n / 12);
    const every = years > 20 ? 5 : years > 8 ? 2 : 1;
    const out: { n: number; label: string }[] = [];
    for (let y = 0; y * 12 <= n; y += every)
      out.push({ n: y * 12, label: y === 0 ? 'Start' : `Yr ${y}` });
    return out;
  });

  readonly x = (n: number) => this.s().x(n);
  readonly y = (v: number) => this.s().y(v);
  readonly compact = compact;

  readonly readout = computed(() => {
    const c = this.cursor();
    if (c === null) return null;
    const p = this.planPts()[Math.min(c, this.planPts().length - 1)];
    const b = this.basePts()[Math.min(c, this.basePts().length - 1)];
    const cur = this.currency();
    return {
      n: c,
      label:
        c === 0 ? 'Start' : `Payment ${c} · ${monthLabel(addMonths(this.startMonth(), c - 1))}`,
      balance: money(c < this.planPts().length ? p.balance : 0, cur, false),
      interest: money(p.cumInterest, cur, false),
      baseBalance: money(b.balance, cur, false),
      baseInterest: money(b.cumInterest, cur, false),
    };
  });

  readonly label = computed(() => {
    const cur = this.currency();
    const p = this.plan();
    return `Balance falls from ${money(this.principal(), cur, false)} to zero over ${p.months} payments; total interest ${money(p.totalInterest, cur, false)}. Use the arrow keys to read values year by year.`;
  });

  onMove(ev: PointerEvent, svg: Element): void {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const vx = ((ev.clientX - rect.left) / rect.width) * this.box.width;
    const w = this.box.width - this.box.pad.left - this.box.pad.right;
    const n = Math.round(((vx - this.box.pad.left) / w) * this.maxN());
    this.cursor.set(Math.max(0, Math.min(this.maxN(), n)));
  }

  onKey(ev: KeyboardEvent): void {
    const max = this.maxN();
    const cur = this.cursor() ?? -1;
    const step = ev.shiftKey ? 1 : 12;
    let next: number | null = null;
    if (ev.key === 'ArrowRight') next = Math.min(max, cur < 0 ? 0 : cur + step);
    else if (ev.key === 'ArrowLeft') next = Math.max(0, cur < 0 ? 0 : cur - step);
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = max;
    else if (ev.key === 'Escape') {
      this.cursor.set(null);
      return;
    }
    if (next !== null) {
      ev.preventDefault();
      this.cursor.set(next);
    }
  }
}
