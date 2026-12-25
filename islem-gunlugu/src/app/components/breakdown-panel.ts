import { Component, computed, inject } from '@angular/core';
import { DIMENSIONS, groupLabel, LEAK_MIN_TRADES, type Group } from '../engine/breakdown';
import { money, percent, rText, tone } from '../format';
import { JournalStore } from '../journal-store';

@Component({
  selector: 'app-breakdown-panel',
  template: `
    <section class="panel" aria-label="Where the result comes from">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="title">Where the result comes from</h2>
        <div class="seg" role="group" aria-label="Group trades by">
          @for (d of dimensions; track d.id) {
            <button
              type="button"
              [attr.aria-pressed]="store.dimension() === d.id"
              (click)="store.dimension.set(d.id)"
            >
              {{ d.label }}
            </button>
          }
        </div>
      </div>

      <div class="mt-4 overflow-x-auto">
        <table class="num w-full text-sm">
          <thead class="text-left text-muted">
            <tr class="border-b border-line *:pb-2 *:font-medium">
              <th scope="col">{{ current().label }}</th>
              <th scope="col" class="text-right">Trades</th>
              <th scope="col" class="pl-4 text-right max-sm:hidden">Win rate</th>
              <th scope="col" class="pl-4 text-right">Average</th>
              <th scope="col" class="pl-4 text-right">Net</th>
              <th scope="col" class="w-1/4 pl-4 max-md:hidden">
                <span class="sr-only">Net, as a bar</span>
              </th>
              @if (current().atEntry) {
                <th scope="col" class="pl-4 text-right">Leave out</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (g of store.groups(); track g.id) {
              <tr
                class="border-b border-line last:border-0 *:py-2"
                [class.text-muted]="store.leftOut().has(g.id)"
              >
                <th scope="row" class="text-left font-medium">{{ g.label }}</th>
                <td class="text-right">{{ g.count }}</td>
                <td class="pl-4 text-right max-sm:hidden">{{ percent(g.winRate) }}</td>
                <td class="pl-4 text-right">{{ r(g.averageR) }}</td>
                <td class="pl-4 text-right font-medium" [class]="tone(g.net)">{{ cash(g.net) }}</td>
                <td class="pl-4 max-md:hidden">
                  <div class="relative h-3" aria-hidden="true">
                    <div class="absolute -inset-y-1 w-px bg-line" [style.left.%]="zero()"></div>
                    <div
                      class="absolute inset-y-0"
                      [class]="g.net < 0 ? 'rounded-l bg-loss' : 'rounded-r bg-gain'"
                      [style.left.%]="g.net < 0 ? zero() - share(g) : zero()"
                      [style.width.%]="share(g)"
                    ></div>
                  </div>
                </td>
                @if (current().atEntry) {
                  <td class="pl-4 text-right">
                    <input
                      type="checkbox"
                      class="size-4 accent-ink"
                      [attr.aria-label]="'Leave out ' + g.label"
                      [checked]="store.leftOut().has(g.id)"
                      (change)="store.toggleLeftOut(g.id)"
                    />
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (store.dimension() === 'tag') {
        <p class="hint mt-3">A trade with two tags is counted in both rows.</p>
      } @else if (!current().atEntry) {
        <p class="hint mt-3">
          You cannot leave these out: how long a trade lasts is only known afterwards. Losing trades
          hit their stop quickly, so skipping short trades would just mean skipping losses.
        </p>
      }

      @if (store.leaks().length) {
        <div class="mt-5 border-t border-line pt-4">
          <h3 class="text-sm font-semibold">Most expensive habits</h3>
          <ul class="mt-2 flex flex-wrap gap-2">
            @for (g of store.leaks(); track g.id) {
              <li>
                <button
                  type="button"
                  class="btn h-auto py-1.5"
                  [attr.aria-label]="g.label + ' ' + cash(g.net) + ' ' + action(g)"
                  (click)="store.toggleLeftOut(g.id)"
                >
                  <span>{{ g.label }}</span>
                  <span class="num text-loss">{{ cash(g.net) }}</span>
                  <span class="text-muted">{{
                    store.leftOut().has(g.id) ? 'Put back' : 'Leave out'
                  }}</span>
                </button>
              </li>
            }
          </ul>
          <p class="hint mt-2">
            Groups of {{ minTrades }} or more trades that lost money. Some group always comes last
            by chance, so treat this as a question to test on your next trades.
          </p>
        </div>
      }
    </section>
  `,
})
export class BreakdownPanel {
  readonly store = inject(JournalStore);
  readonly dimensions = DIMENSIONS;
  readonly minTrades = LEAK_MIN_TRADES;
  readonly percent = percent;
  readonly r = rText;
  readonly tone = tone;
  readonly current = computed(() => DIMENSIONS.find((d) => d.id === this.store.dimension())!);

  private readonly extent = computed(() => {
    const nets = this.store.groups().map((g) => g.net);
    const low = Math.min(0, ...nets);
    return { low, size: Math.max(0, ...nets) - low || 1 };
  });
  readonly zero = computed(() => (-this.extent().low / this.extent().size) * 100);
  share(g: Group) {
    return (Math.abs(g.net) / this.extent().size) * 100;
  }
  action(g: Group) {
    return this.store.leftOut().has(g.id) ? 'Put back' : 'Leave out';
  }
  cash(value: number) {
    return money(value, this.store.currency(), true);
  }
}

@Component({
  selector: 'app-what-if',
  template: `
    @if (store.whatIf(); as w) {
      <div class="mb-4 rounded-md border border-alt/60 p-3 text-sm" data-testid="what-if">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-semibold">What if you had left out</span>
          @for (id of store.leftOut(); track id) {
            <button
              type="button"
              class="btn h-7 px-2"
              [attr.aria-label]="'Put back ' + label(id)"
              (click)="store.toggleLeftOut(id)"
            >
              {{ label(id) }} <span aria-hidden="true">✕</span>
            </button>
          }
          <button type="button" class="link ml-auto" (click)="store.clearLeftOut()">Reset</button>
        </div>
        <dl class="num mt-2 flex flex-wrap gap-x-6 gap-y-1">
          @for (row of rows(); track row.label) {
            <div class="flex gap-1.5">
              <dt class="text-muted">{{ row.label }}</dt>
              <dd>
                {{ row.before }} <span class="mx-1" aria-label="becomes">→</span>
                <strong>{{ row.after }}</strong>
              </dd>
            </div>
          }
        </dl>
        <p class="mt-2 text-muted">
          {{ w.removed }} trades fewer, same size for the rest. This is hindsight: it shows what a
          rule would have been worth, not what it will be worth.
        </p>
      </div>
    }
  `,
})
export class WhatIf {
  readonly store = inject(JournalStore);
  readonly label = (id: string) => groupLabel(id);
  readonly rows = computed(() => {
    const w = this.store.whatIf()!;
    const cur = this.store.currency();
    const fall = (d: { share: number } | null) => (d ? `−${percent(d.share, 1)}` : 'none');
    return [
      {
        label: 'Net',
        before: money(this.store.summary().net, cur, true),
        after: money(w.summary.net, cur, true),
      },
      { label: 'Average', before: rText(this.store.edge().mean), after: rText(w.edge.mean) },
      {
        label: 'Low end of range',
        before: rText(this.store.edge().low),
        after: rText(w.edge.low),
      },
      { label: 'Drawdown', before: fall(this.store.drawdown()), after: fall(w.drawdown) },
    ];
  });
}
