import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TradeInput, TradeResult, formatPrice } from '../lib/risk';

interface Level {
  label: string;
  price: number;
  y: number;
  tone: 'entry' | 'stop' | 'target' | 'liq';
}

const H = 260;
const PAD = 18;

/** Vertical price chart: where entry, stop, targets and liquidation sit relative to each other. */
@Component({
  selector: 'app-price-ladder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="ladder-title">
      <h2 id="ladder-title" class="card-title">Price map</h2>
      <svg
        [attr.viewBox]="'0 0 320 ' + height"
        class="h-auto w-full"
        role="img"
        [attr.aria-label]="summary()"
      >
        @if (zones(); as z) {
          <rect
            x="96"
            [attr.y]="z.lossTop"
            width="120"
            [attr.height]="z.lossHeight"
            class="fill-rose-500/15"
          />
          @if (z.profitHeight > 0) {
            <rect
              x="96"
              [attr.y]="z.profitTop"
              width="120"
              [attr.height]="z.profitHeight"
              class="fill-emerald-500/15"
            />
          }
        }
        @for (l of levels(); track l.label) {
          <g [attr.transform]="'translate(0,' + l.y + ')'" [attr.class]="tone(l.tone)">
            <line
              x1="90"
              x2="222"
              y1="0"
              y2="0"
              stroke="currentColor"
              stroke-width="2"
              [attr.stroke-dasharray]="l.tone === 'liq' ? '4 4' : null"
            />
            <text x="84" y="4" text-anchor="end" class="fill-current text-[11px] font-semibold">
              {{ l.label }}
            </text>
            <text x="228" y="4" class="fill-current text-[11px] tabular-nums">
              {{ fmt(l.price) }}
            </text>
          </g>
        }
      </svg>
    </section>
  `,
})
export class PriceLadder {
  readonly input = input.required<TradeInput>();
  readonly result = input.required<TradeResult>();
  readonly height = H;
  readonly fmt = formatPrice;

  readonly levels = computed<Level[]>(() => {
    const i = this.input();
    const r = this.result();
    const raw: Omit<Level, 'y'>[] = [
      { label: 'Entry', price: i.entry, tone: 'entry' },
      { label: 'Stop', price: i.stop, tone: 'stop' },
      ...i.targets.map((t, n) => ({
        label: `TP${n + 1}`,
        price: t.price,
        tone: 'target' as const,
      })),
    ];
    // Liquidation only when it is close enough to matter on this chart.
    const span = Math.max(...raw.map((l) => l.price)) - Math.min(...raw.map((l) => l.price));
    if (r.liquidationPrice !== null && Math.abs(r.liquidationPrice - i.entry) <= span * 1.5)
      raw.push({ label: 'Liq.', price: r.liquidationPrice, tone: 'liq' });
    const max = Math.max(...raw.map((l) => l.price));
    const min = Math.min(...raw.map((l) => l.price));
    const scale = (p: number) =>
      max === min ? H / 2 : PAD + ((max - p) / (max - min)) * (H - 2 * PAD);
    return raw.map((l) => ({ ...l, y: scale(l.price) }));
  });

  readonly zones = computed(() => {
    const ls = this.levels();
    const y = (tone: Level['tone']) => ls.filter((l) => l.tone === tone).map((l) => l.y);
    const entry = y('entry')[0];
    const stop = y('stop')[0];
    const targets = y('target');
    const far = targets.length
      ? targets.reduce((a, b) => (Math.abs(b - entry) > Math.abs(a - entry) ? b : a))
      : entry;
    return {
      lossTop: Math.min(entry, stop),
      lossHeight: Math.abs(entry - stop),
      profitTop: Math.min(entry, far),
      profitHeight: Math.abs(entry - far),
    };
  });

  readonly summary = computed(() =>
    this.levels()
      .map((l) => `${l.label} ${formatPrice(l.price)}`)
      .join(', '),
  );

  tone(t: Level['tone']): string {
    return {
      entry: 'text-slate-700 dark:text-slate-200',
      stop: 'text-rose-600 dark:text-rose-400',
      target: 'text-emerald-600 dark:text-emerald-400',
      liq: 'text-amber-600 dark:text-amber-400',
    }[t];
  }
}
