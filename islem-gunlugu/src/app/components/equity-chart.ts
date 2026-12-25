import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import type { EquityPoint } from '../engine/stats';
import { toMinutes } from '../engine/trade';
import { dayText, money, monthText, percent, rText, timeText } from '../format';

const HEIGHT = 260;
const DEPTH = 64;
const LEFT = 62;
const RIGHT = 14;
const TOP = 12;

/** Round axis values that cover the range in about `count` steps. */
export function ticks(from: number, to: number, count: number): number[] {
  const raw = (to - from) / count || 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let i = Math.ceil(from / step); i * step <= to; i++) out.push(i * step);
  return out;
}

@Component({
  selector: 'app-equity-chart',
  template: `
    <div class="relative">
      <svg
        class="block w-full touch-pan-y"
        [attr.height]="total"
        [attr.viewBox]="'0 0 ' + width() + ' ' + total"
        tabindex="0"
        role="img"
        [attr.aria-label]="summary()"
        (pointermove)="point($event)"
        (pointerdown)="point($event)"
        (pointerleave)="active.set(null)"
        (blur)="active.set(null)"
        (keydown)="onKey($event)"
      >
        @for (t of yTicks(); track t.value) {
          <line
            class="stroke-line"
            [attr.x1]="left"
            [attr.x2]="width() - right"
            [attr.y1]="t.y"
            [attr.y2]="t.y"
          />
          <text
            class="num fill-muted text-[11px]"
            text-anchor="end"
            [attr.x]="left - 8"
            [attr.y]="t.y + 4"
          >
            {{ t.label }}
          </text>
        }
        @for (t of xTicks(); track t.label) {
          <text class="fill-muted text-[11px]" [attr.x]="t.x" [attr.y]="height + 16">
            {{ t.label }}
          </text>
        }
        <line
          class="stroke-muted"
          stroke-dasharray="2 4"
          [attr.x1]="left"
          [attr.x2]="width() - right"
          [attr.y1]="y(start())"
          [attr.y2]="y(start())"
        />
        <path
          class="fill-none stroke-ink"
          stroke-width="2"
          stroke-linejoin="round"
          data-testid="curve"
          [attr.d]="path(curve())"
        />
        @if (alternative(); as alt) {
          <path
            class="fill-none stroke-alt"
            stroke-width="2"
            stroke-dasharray="6 3"
            stroke-linejoin="round"
            data-testid="what-if-curve"
            [attr.d]="path(alt)"
          />
        }

        <text class="fill-muted text-[11px]" [attr.x]="left" [attr.y]="depthTop - 7">
          Below the last high
        </text>
        <line
          class="stroke-line"
          [attr.x1]="left"
          [attr.x2]="width() - right"
          [attr.y1]="depthTop"
          [attr.y2]="depthTop"
        />
        <path class="fill-loss/25 stroke-loss" stroke-width="1.5" [attr.d]="depthPath()" />
        <text
          class="num fill-muted text-[11px]"
          text-anchor="end"
          [attr.x]="left - 8"
          [attr.y]="total - 4"
        >
          {{ deepest() }}
        </text>

        @if (marker(); as m) {
          <line
            class="stroke-muted"
            [attr.x1]="m.x"
            [attr.x2]="m.x"
            [attr.y1]="top"
            [attr.y2]="total"
          />
          <circle
            class="fill-ink stroke-surface"
            stroke-width="2"
            r="5"
            [attr.cx]="m.x"
            [attr.cy]="m.y"
          />
        }
      </svg>
      @if (marker(); as m) {
        <div class="tip num" [style.left.px]="m.tipLeft" [style.top.px]="0">
          <p class="font-semibold">{{ m.balance }}</p>
          <p>{{ m.trade }}</p>
          <p class="text-muted">{{ m.time }}</p>
          @if (m.alternative) {
            <p class="mt-1 border-t border-line pt-1">What if: {{ m.alternative }}</p>
          }
        </div>
      }
      <p class="sr-only" aria-live="polite">{{ spoken() }}</p>
    </div>
  `,
})
export class EquityChart {
  readonly curve = input.required<EquityPoint[]>();
  readonly alternative = input<EquityPoint[] | null>(null);
  readonly start = input.required<number>();
  readonly currency = input.required<string>();

  readonly width = signal(800);
  readonly active = signal<number | null>(null);
  private readonly byKeyboard = signal(false);

  readonly left = LEFT;
  readonly right = RIGHT;
  readonly top = TOP;
  readonly height = HEIGHT;
  readonly depthTop = HEIGHT + 48;
  readonly total = HEIGHT + 48 + DEPTH;

  private readonly times = computed(() => this.curve().map((p) => toMinutes(p.at)!));

  /** The line starts at the first entry, with the money that was there before any result. */
  private readonly range = computed(() => {
    const curve = this.curve();
    const from = Math.min(...curve.map((p) => toMinutes(p.closed.trade.openedAt)!));
    const to = this.times().at(-1)!;
    const values = [
      this.start(),
      ...curve.map((p) => p.balance),
      ...(this.alternative() ?? []).map((p) => p.balance),
    ];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const pad = (high - low) * 0.06 || Math.abs(high) * 0.01 || 1;
    return { from, to: Math.max(to, from + 1), low: low - pad, high: high + pad };
  });

  private x(minutes: number): number {
    const { from, to } = this.range();
    return LEFT + ((minutes - from) / (to - from)) * (this.width() - LEFT - RIGHT);
  }
  y(value: number): number {
    const { low, high } = this.range();
    return HEIGHT - ((value - low) / (high - low)) * (HEIGHT - TOP);
  }

  path(curve: EquityPoint[]): string {
    const first = `M${LEFT},${this.y(this.start()).toFixed(1)}`;
    const points = curve.map(
      (p) => `L${this.x(toMinutes(p.at)!).toFixed(1)},${this.y(p.balance).toFixed(1)}`,
    );
    // Without the trades at the end, the balance simply stays where it was.
    const last = curve.at(-1)?.balance ?? this.start();
    return `${first}${points.join('')}L${(this.width() - RIGHT).toFixed(1)},${this.y(last).toFixed(1)}`;
  }

  private readonly worst = computed(() => Math.max(0, ...this.curve().map((p) => p.drawdown)));
  readonly deepest = computed(() => (this.worst() ? `−${percent(this.worst(), 1)}` : '0%'));
  readonly depthPath = computed(() => {
    const scale = DEPTH - 6;
    const points = this.curve().map(
      (p) =>
        `L${this.x(toMinutes(p.at)!).toFixed(1)},${(this.depthTop + (p.drawdown / (this.worst() || 1)) * scale).toFixed(1)}`,
    );
    return `M${LEFT},${this.depthTop}${points.join('')}L${this.width() - RIGHT},${this.depthTop}Z`;
  });

  readonly yTicks = computed(() =>
    ticks(this.range().low, this.range().high, 5).map((value) => ({
      value,
      y: this.y(value),
      label: new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumSignificantDigits: 5,
      }).format(value),
    })),
  );

  readonly xTicks = computed(() => {
    const { from, to } = this.range();
    const room = Math.max(2, Math.floor((this.width() - LEFT - RIGHT) / 90));
    const first = new Date(from * 60_000);
    const months: { at: number; label: string }[] = [];
    for (let i = 1; ; i++) {
      const at = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1) / 60_000;
      if (at >= to) break;
      months.push({ at, label: monthText(new Date(at * 60_000).toISOString()) });
    }
    if (months.length < 2) {
      const start = new Date(from * 60_000).toISOString();
      return [{ x: LEFT, label: dayText(start) }];
    }
    const every = Math.ceil(months.length / room);
    return months
      .filter((_, i) => i % every === 0)
      .map((m) => ({ x: this.x(m.at), label: m.label }))
      .filter((m) => m.x < this.width() - 60);
  });

  readonly marker = computed(() => {
    const i = this.active();
    const p = i === null ? undefined : this.curve()[i];
    if (i === null || !p) return null;
    const x = this.x(this.times()[i]);
    const alt = this.alternative();
    const same = alt?.findLast((a) => a.at <= p.at);
    const c = p.closed;
    return {
      x,
      y: this.y(p.balance),
      tipLeft: x > this.width() / 2 ? Math.max(0, x - 200) : x + 12,
      balance: money(p.balance, this.currency()),
      trade: `${c.trade.symbol} ${money(c.net, this.currency(), true)}${c.r === null ? '' : ` (${rText(c.r)})`}`,
      time: timeText(p.at),
      alternative: alt ? money(same?.balance ?? this.start(), this.currency()) : '',
    };
  });

  readonly spoken = computed(() => {
    const m = this.marker();
    return m && this.byKeyboard() ? `${m.time}: balance ${m.balance}, ${m.trade}` : '';
  });

  readonly summary = computed(() => {
    const last = this.curve().at(-1)!;
    return (
      `Balance from ${money(this.start(), this.currency())} to ${money(last.balance, this.currency())} ` +
      `over ${this.curve().length} trades. Use the arrow keys to read each trade.`
    );
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => {
        if (entry.contentRect.width > 0) this.width.set(Math.round(entry.contentRect.width));
      });
      observer.observe(host.firstElementChild!);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  point(e: PointerEvent) {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    const px = e.clientX - box.left;
    let best = 0;
    this.times().forEach((t, i) => {
      if (Math.abs(this.x(t) - px) < Math.abs(this.x(this.times()[best]) - px)) best = i;
    });
    this.byKeyboard.set(false);
    this.active.set(best);
  }

  onKey(e: KeyboardEvent) {
    const last = this.curve().length - 1;
    const now = Math.min(this.active() ?? (e.key === 'ArrowRight' ? -1 : last + 1), last + 1);
    const next: Record<string, number | null> = {
      ArrowRight: Math.min(last, now + 1),
      ArrowLeft: Math.max(0, now - 1),
      Home: 0,
      End: last,
      Escape: null,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    this.byKeyboard.set(true);
    this.active.set(next[e.key]);
  }
}
