import { Component, computed, inject } from '@angular/core';
import { MIN_SAMPLE, type Verdict } from '../engine/stats';
import { dayText, money, percent, plain, rText, tone } from '../format';
import { JournalStore } from '../journal-store';

const TEXT: Record<Verdict, { title: string; body: string }> = {
  'too-few': {
    title: 'Too few trades to judge',
    body: `It takes at least ${MIN_SAMPLE} closed trades with a stop. Below that, a few lucky wins decide the average.`,
  },
  edge: {
    title: 'This looks like a real edge',
    body: 'Even the low end of the range is above zero. That holds for these trades, not for a market that changes.',
  },
  unclear: {
    title: 'This could still be luck',
    body: 'The range includes zero, so these trades do not yet show whether you make or lose money in the long run.',
  },
  losing: {
    title: 'This way of trading loses money',
    body: 'Even the high end of the range is below zero. More trades of the same kind will not fix it.',
  },
};

@Component({
  selector: 'app-edge-panel',
  template: `
    <section class="panel grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10" aria-label="Your edge">
      <div>
        <h2 class="hint">Average result per trade</h2>
        <p
          class="num mt-1 text-5xl font-semibold tracking-tight [font-stretch:112%]"
          data-testid="average-r"
        >
          {{ r(edge().mean) }}
        </p>
        <p class="mt-3 font-semibold" data-testid="verdict">{{ text().title }}</p>
        <p class="hint mt-1 max-w-prose">{{ text().body }}</p>

        @if (scale(); as s) {
          <div class="mt-5 max-w-md">
            <div class="relative h-8" aria-hidden="true">
              <div class="absolute inset-x-0 top-1/2 h-px bg-line"></div>
              <div class="absolute inset-y-0 w-px bg-ink" [style.left.%]="s.zero"></div>
              <div
                class="absolute top-1/2 h-2.5 -translate-y-1/2 rounded bg-muted/45"
                [style.left.%]="s.low"
                [style.width.%]="s.high - s.low"
              ></div>
              <div
                class="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-surface"
                [class]="edge().mean! >= 0 ? 'bg-gain' : 'bg-loss'"
                [style.left.%]="s.mean"
              ></div>
              <span
                class="num absolute top-full -translate-x-1/2 text-xs text-muted"
                [style.left.%]="s.zero"
                >0</span
              >
            </div>
            <p class="hint num mt-5" data-testid="range">
              95% range: {{ r(edge().low) }} to {{ r(edge().high) }}, from {{ edge().count }} trades
              with a stop
            </p>
          </div>
        } @else {
          <p class="hint num mt-3">
            {{ edge().count }} of {{ summary().count }} closed trades have a stop.
          </p>
        }
      </div>

      <dl class="grid grid-cols-2 content-start gap-x-6 sm:grid-cols-3 lg:grid-cols-2">
        @for (f of figures(); track f.label) {
          <div class="border-t border-line py-2.5">
            <dt class="hint">{{ f.label }}</dt>
            <dd class="num text-xl font-semibold" [class]="f.tone">{{ f.value }}</dd>
            <dd class="num text-xs text-muted">{{ f.detail }}</dd>
          </div>
        }
      </dl>
    </section>
  `,
})
export class EdgePanel {
  private readonly store = inject(JournalStore);
  readonly edge = this.store.edge;
  readonly summary = this.store.summary;
  readonly r = rText;
  readonly text = computed(() => TEXT[this.edge().verdict]);

  /** Positions in percent. The scale always contains zero, because zero is the question. */
  readonly scale = computed(() => {
    const { low, high, mean } = this.edge();
    if (low === null || high === null || mean === null) return null;
    const from = Math.min(low, 0);
    const to = Math.max(high, 0);
    const pad = (to - from) * 0.12 || 1;
    const at = (v: number) => ((v - from + pad) / (to - from + 2 * pad)) * 100;
    return { low: at(low), high: at(high), mean: at(mean), zero: at(0) };
  });

  readonly figures = computed(() => {
    const s = this.summary();
    const d = this.store.drawdown();
    const cur = this.store.currency();
    const m = (v: number | null) => (v === null ? '–' : money(v, cur, false, 100));
    return [
      {
        label: 'Net result',
        value: money(s.net, cur, true),
        tone: tone(s.net),
        detail: `after ${money(s.fees, cur)} in fees`,
      },
      {
        label: 'Win rate',
        value: percent(s.winRate),
        tone: '',
        detail: `${s.wins} won, ${s.losses} lost`,
      },
      {
        label: 'Average win / loss',
        value: `${m(s.averageWin)} / ${m(s.averageLoss)}`,
        tone: '',
        detail: `${s.perTrade === null ? '–' : money(s.perTrade, cur, true)} per trade`,
      },
      {
        label: 'Profit factor',
        value: plain(s.profitFactor, 2),
        tone: '',
        detail: s.profitFactor === null ? 'needs a losing trade' : 'won per 1 lost',
      },
      {
        label: 'Deepest drawdown',
        value: d ? `−${percent(d.share, 1)}` : '–',
        tone: '',
        detail: !d
          ? 'never below a high'
          : `${money(d.amount, cur)}, ${d.recoveredAt ? `recovered ${dayText(d.recoveredAt)}` : 'not recovered yet'}`,
      },
      {
        label: 'Longest losing run',
        value: String(s.worstLosingRun),
        tone: '',
        detail: 'trades in a row',
      },
    ];
  });
}
