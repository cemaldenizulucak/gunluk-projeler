import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { LedgerStore } from './store';
import { Transaction, monthLabel } from './lib/ledger';
import { CURRENCIES, Currency, money, pct } from './lib/format';
import { TxForm } from './components/tx-form';
import { TxList } from './components/tx-list';
import { DonutChart } from './components/donut-chart';
import { MonthBars } from './components/month-bars';
import { BudgetList } from './components/budget-list';

@Component({
  selector: 'app-root',
  imports: [TxForm, TxList, DonutChart, MonthBars, BudgetList],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'shortcut($event)' },
})
export class App {
  protected readonly store = inject(LedgerStore);
  protected readonly currencies = CURRENCIES;
  protected readonly money = money;
  protected readonly editing = signal<Transaction | null>(null);
  private readonly form = viewChild.required(TxForm);

  protected readonly title = computed(() => monthLabel(this.store.month()));

  protected readonly cards = computed(() => {
    const t = this.store.totals();
    const p = this.store.prevTotals();
    const c = this.store.currency();
    return [
      { label: 'Income', value: money(t.income, c), tone: 'text-emerald-600 dark:text-emerald-400', hint: vs(t.income, p.income, c) },
      { label: 'Expenses', value: money(t.expense, c), tone: 'text-rose-600 dark:text-rose-400', hint: vs(t.expense, p.expense, c) },
      { label: 'Net', value: (t.net > 0 ? '+' : '') + money(t.net, c), tone: t.net < 0 ? 'text-rose-600 dark:text-rose-400' : '', hint: vs(t.net, p.net, c) },
      { label: 'Savings rate', value: t.savingsRate === null ? '—' : pct(t.savingsRate), tone: '', hint: t.savingsRate === null ? 'No income this month' : 'of income kept' },
    ];
  });

  protected onSaved(e: { tx: Omit<Transaction, 'id'>; id?: string }) {
    this.store.save(e.tx, e.id);
    this.editing.set(null);
  }

  protected onRemove(id: string) {
    if (this.editing()?.id === id) this.editing.set(null);
    this.store.remove(id);
  }

  protected setCurrency(v: string) {
    this.store.currency.set(v as Currency);
  }

  protected exportCsv() {
    const blob = new Blob([this.store.csv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `budget-${this.store.month()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  /** N new transaction, ←/→ previous/next month, T theme, Esc cancel edit (ignored while typing). */
  protected shortcut(e: KeyboardEvent) {
    if (e.key === 'Escape' && this.editing()) {
      this.editing.set(null);
      return;
    }
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase();
    if (k === 'n') {
      e.preventDefault();
      this.form().focus();
    } else if (e.key === 'ArrowLeft') this.store.goMonth(-1);
    else if (e.key === 'ArrowRight') this.store.goMonth(1);
    else if (k === 't') this.store.dark.update((d) => !d);
  }
}

function vs(now: number, prev: number, c: Currency): string {
  const d = now - prev;
  if (!prev && !now) return 'No activity last month';
  if (d === 0) return 'Same as last month';
  return `${d > 0 ? '+' : '−'}${money(Math.abs(d), c, 0)} vs last month`;
}
