import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TradeInput, formatMoney, formatQty, riskLadder } from '../lib/risk';

/** The same trade at several risk levels, so you can see how size scales. */
@Component({
  selector: 'app-risk-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="risk-table-title">
      <h2 id="risk-table-title" class="card-title">Size at other risk levels</h2>
      <div class="overflow-x-auto">
        <table class="w-full text-sm tabular-nums">
          <thead class="text-left text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th class="py-1 font-medium">Risk</th>
              <th class="font-medium">Amount</th>
              <th class="font-medium">Size</th>
              <th class="text-right font-medium">Margin</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.riskPct) {
              <tr
                class="border-t border-slate-100 dark:border-slate-800"
                [class.active-row]="row.riskPct === activePct()"
              >
                <td class="py-1.5 font-medium">{{ row.riskPct }} %</td>
                <td>{{ money(row.riskAmount, currency()) }}</td>
                <td>{{ qty(row.qty) }}</td>
                <td class="text-right" [class.text-rose-600]="row.margin > input().balance">
                  {{ money(row.margin, currency()) }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class RiskTable {
  readonly input = input.required<TradeInput>();
  readonly currency = input('USD');
  readonly rows = computed(() => riskLadder(this.input()));
  readonly activePct = computed(() => {
    const i = this.input();
    return i.riskMode === 'percent' ? i.riskValue : (i.riskValue / i.balance) * 100;
  });
  readonly money = formatMoney;
  readonly qty = formatQty;
}
