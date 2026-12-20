import { Component, computed, input, output, signal } from '@angular/core';
import { amortize } from '../../lib/loan';
import { Scenario } from '../../lib/state';
import { duration, money, monthLabel } from '../../lib/format';

@Component({
  selector: 'app-scenarios',
  templateUrl: './scenarios.html',
})
export class Scenarios {
  readonly items = input.required<Scenario[]>();
  readonly canSave = input(true);
  readonly save = output<string>();
  readonly load = output<Scenario>();
  readonly remove = output<string>();

  readonly name = signal('');
  readonly full = computed(() => this.items().length >= 6);

  /** Each saved scenario's headline numbers, so they can be compared side by side. */
  readonly rows = computed(() => {
    const list = this.items().map((s) => ({ s, r: amortize(s.state) }));
    const minInterest = Math.min(...list.map((x) => x.r.totalInterest));
    return list.map(({ s, r }) => ({
      scenario: s,
      payment: money(r.firstPayment, s.state.currency),
      interest: money(r.totalInterest, s.state.currency, false),
      payoff: monthLabel(r.payoffMonth),
      length: duration(r.months),
      best: list.length > 1 && r.totalInterest === minInterest,
      terms: `${money(s.state.principal, s.state.currency, false)} · ${s.state.annualRate}% · ${s.state.years} yrs`,
    }));
  });

  submit(ev: Event): void {
    ev.preventDefault();
    const n = this.name().trim();
    if (!n || this.full() || !this.canSave()) return;
    this.save.emit(n);
    this.name.set('');
  }
}
