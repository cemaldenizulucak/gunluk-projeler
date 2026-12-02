import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Point } from '../lib/metrics';
import { money, shortDate, short } from '../lib/format';

const W = 640;
const H = 240;
const PAD = { l: 48, r: 12, t: 12, b: 28 };

/**
 * Hand-written SVG line chart: no chart library, fully typed, themeable with
 * Tailwind classes. Focus it and use ← → Home End to read each point.
 */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <svg
        [attr.viewBox]="'0 0 ' + W + ' ' + H"
        class="h-60 w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        role="img"
        tabindex="0"
        [attr.aria-label]="summary()"
        (mousemove)="hover($event)"
        (mouseleave)="active.set(null)"
        (blur)="active.set(null)"
        (keydown)="key($event)"
      >
        @for (t of ticks(); track t.y) {
          <line [attr.x1]="PAD.l" [attr.x2]="W - PAD.r" [attr.y1]="t.y" [attr.y2]="t.y" class="stroke-slate-200 dark:stroke-slate-800" />
          <text [attr.x]="PAD.l - 6" [attr.y]="t.y + 4" text-anchor="end" class="fill-slate-400 text-[11px]">{{ t.label }}</text>
        }
        @for (x of xLabels(); track x.i) {
          <text [attr.x]="x.x" [attr.y]="H - 8" text-anchor="middle" class="fill-slate-400 text-[11px]">{{ x.label }}</text>
        }
        @if (prevPath()) {
          <path [attr.d]="prevPath()" fill="none" class="stroke-slate-400 dark:stroke-slate-500" stroke-width="1.5" stroke-dasharray="4 4" />
        }
        <path [attr.d]="areaPath()" class="fill-indigo-500/10" />
        <path [attr.d]="linePath()" fill="none" class="stroke-indigo-500" stroke-width="2.5" stroke-linejoin="round" />
        @if (activePoint(); as p) {
          <line [attr.x1]="p.x" [attr.x2]="p.x" [attr.y1]="PAD.t" [attr.y2]="H - PAD.b" class="stroke-slate-300 dark:stroke-slate-600" />
          <circle [attr.cx]="p.x" [attr.cy]="p.y" r="5" class="fill-indigo-500 stroke-white dark:stroke-slate-900" stroke-width="2" />
        }
      </svg>
      @if (activePoint(); as p) {
        <div
          class="pointer-events-none absolute top-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800"
          [style.left.%]="(p.x / W) * 100"
          [style.transform]="p.x > W / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)'"
          role="status"
          data-testid="chart-tooltip"
        >
          <div class="font-medium">{{ p.date }}</div>
          <div class="tabular-nums text-indigo-600 dark:text-indigo-400">{{ p.value }}</div>
          @if (p.prev !== null) {
            <div class="tabular-nums text-slate-500">Previous: {{ p.prev }}</div>
          }
        </div>
      }
    </div>
  `,
})
export class LineChart {
  protected readonly W = W;
  protected readonly H = H;
  protected readonly PAD = PAD;

  readonly points = input.required<Point[]>();
  readonly previous = input<Point[]>([]);
  protected readonly active = signal<number | null>(null);

  private readonly max = computed(() => {
    const m = Math.max(0, ...this.points().map((p) => p.value), ...this.previous().map((p) => p.value));
    return niceCeil(m);
  });

  private x(i: number, n: number) {
    return PAD.l + (n <= 1 ? (W - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (W - PAD.l - PAD.r));
  }
  private y(v: number) {
    return PAD.t + (1 - v / (this.max() || 1)) * (H - PAD.t - PAD.b);
  }
  private path(pts: Point[], n: number) {
    return pts.map((p, i) => `${i ? 'L' : 'M'}${this.x(i, n).toFixed(1)},${this.y(p.value).toFixed(1)}`).join(' ');
  }

  protected readonly linePath = computed(() => this.path(this.points(), this.points().length));
  protected readonly prevPath = computed(() => {
    const prev = this.previous().slice(0, this.points().length);
    return prev.length ? this.path(prev, this.points().length) : '';
  });
  protected readonly areaPath = computed(() => {
    const pts = this.points();
    if (!pts.length) return '';
    const base = H - PAD.b;
    return `${this.path(pts, pts.length)} L${this.x(pts.length - 1, pts.length).toFixed(1)},${base} L${this.x(0, pts.length).toFixed(1)},${base} Z`;
  });

  protected readonly ticks = computed(() =>
    [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: this.y(this.max() * f), label: short(this.max() * f) })),
  );

  protected readonly xLabels = computed(() => {
    const pts = this.points();
    const n = pts.length;
    const step = Math.max(1, Math.ceil(n / 6));
    return pts
      .map((p, i) => ({ i, x: this.x(i, n), label: shortDate(p.label) }))
      .filter((p) => p.i % step === 0);
  });

  protected readonly activePoint = computed(() => {
    const i = this.active();
    const pts = this.points();
    if (i === null || !pts[i]) return null;
    const prev = this.previous()[i];
    return {
      x: this.x(i, pts.length),
      y: this.y(pts[i].value),
      date: shortDate(pts[i].label, true),
      value: money(pts[i].value),
      prev: prev ? money(prev.value) : null,
    };
  });

  protected readonly summary = computed(() => {
    const pts = this.points();
    const total = pts.reduce((s, p) => s + p.value, 0);
    return `Revenue chart, ${pts.length} points, total ${money(total)}. Use arrow keys to read values.`;
  });

  protected hover(e: MouseEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const n = this.points().length;
    const i = Math.round(((vx - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
    this.active.set(Math.min(n - 1, Math.max(0, i)));
  }

  protected key(e: KeyboardEvent) {
    const n = this.points().length;
    if (!n) return;
    const cur = this.active();
    const next =
      e.key === 'ArrowRight' ? (cur === null ? 0 : Math.min(n - 1, cur + 1))
      : e.key === 'ArrowLeft' ? (cur === null ? n - 1 : Math.max(0, cur - 1))
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : e.key === 'Escape' ? null
      : undefined;
    if (next === undefined) return;
    e.preventDefault();
    this.active.set(next);
  }
}

/** Rounds up to 1, 2, 2.5 or 5 × 10ⁿ so axis labels are readable. */
export function niceCeil(v: number): number {
  if (v <= 0) return 0;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}
