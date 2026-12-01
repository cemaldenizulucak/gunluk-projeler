import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TradeResult, formatMoney, formatPrice, formatQty } from '../lib/risk';

@Component({
  selector: 'app-result-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = result();
    @let cur = currency();
    <section class="card" aria-labelledby="result-title" aria-live="polite">
      <h2 id="result-title" class="card-title">Position</h2>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-xs text-slate-500 dark:text-slate-400">Position size</p>
          <p class="text-3xl font-bold tracking-tight tabular-nums sm:text-4xl" data-testid="qty">
            {{ qty(r.qty) }}
          </p>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            {{ symbol() || 'units' }} · worth
            <span class="font-medium text-slate-700 dark:text-slate-200" data-testid="notional">{{
              money(r.notional, cur)
            }}</span>
          </p>
        </div>
        @if (r.rewardRisk !== null) {
          <div class="text-right">
            <p class="text-xs text-slate-500 dark:text-slate-400">Reward : risk</p>
            <p
              class="text-3xl font-bold tabular-nums"
              [class]="
                r.rewardRisk >= 2
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : r.rewardRisk >= 1
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
              "
              data-testid="rr"
            >
              1 : {{ r.rewardRisk.toFixed(2) }}
            </p>
          </div>
        }
      </div>

      <dl class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div class="stat">
          <dt>Risk amount</dt>
          <dd data-testid="risk-amount">{{ money(r.riskAmount, cur) }}</dd>
        </div>
        <div class="stat">
          <dt>Loss at stop (with fees)</dt>
          <dd class="text-rose-600 dark:text-rose-400" data-testid="loss">
            −{{ money(r.lossAtStop, cur) }}
          </dd>
        </div>
        <div class="stat">
          <dt>Stop distance</dt>
          <dd>
            {{ price(r.stopDistance) }} <small>({{ r.stopDistancePct.toFixed(2) }} %)</small>
          </dd>
        </div>
        <div class="stat">
          <dt>Margin needed</dt>
          <dd data-testid="margin">{{ money(r.margin, cur) }}</dd>
        </div>
        <div class="stat">
          <dt>Fees (round trip)</dt>
          <dd>{{ money(r.feesAtStop, cur) }}</dd>
        </div>
        <div class="stat">
          <dt>Est. liquidation</dt>
          <dd data-testid="liq">
            {{ r.liquidationPrice === null ? 'none (1x)' : price(r.liquidationPrice) }}
          </dd>
        </div>
      </dl>

      @if (r.targets.length) {
        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-sm tabular-nums">
            <caption class="sr-only">
              Take-profit targets
            </caption>
            <thead class="text-left text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th class="py-1 font-medium">Target</th>
                <th class="font-medium">Price</th>
                <th class="font-medium">Close</th>
                <th class="font-medium">R</th>
                <th class="text-right font-medium">Net profit</th>
              </tr>
            </thead>
            <tbody>
              @for (t of r.targets; track $index) {
                <tr class="border-t border-slate-100 dark:border-slate-800">
                  <td class="py-1.5 font-medium">TP{{ $index + 1 }}</td>
                  <td>{{ price(t.price) }}</td>
                  <td>
                    {{ qty(t.qty) }} <small class="text-slate-500">({{ t.closePct }} %)</small>
                  </td>
                  <td>{{ t.rMultiple.toFixed(2) }}R</td>
                  <td class="text-right text-emerald-600 dark:text-emerald-400">
                    +{{ money(t.profit, cur) }}
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="border-t border-slate-200 font-semibold dark:border-slate-700">
                <td class="py-1.5" colspan="4">All targets hit</td>
                <td
                  class="text-right text-emerald-600 dark:text-emerald-400"
                  data-testid="total-profit"
                >
                  +{{ money(r.totalProfit, cur) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      }

      @if (r.warnings.length) {
        <ul class="mt-4 space-y-1.5" data-testid="warnings">
          @for (w of r.warnings; track w) {
            <li
              class="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              ⚠ {{ w }}
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class ResultPanel {
  readonly result = input.required<TradeResult>();
  readonly currency = input('USD');
  readonly symbol = input('');

  readonly money = formatMoney;
  readonly price = formatPrice;
  readonly qty = formatQty;
}
