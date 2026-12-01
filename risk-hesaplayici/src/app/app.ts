import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { PlanList } from './components/plan-list';
import { PriceLadder } from './components/price-ladder';
import { ResultPanel } from './components/result-panel';
import { RiskTable } from './components/risk-table';
import { TradeForm } from './components/trade-form';
import { SavedPlan, plansToCsv, toPlan } from './lib/history';
import { calculate, validateTrade } from './lib/risk';
import { Draft, PlanStore, blankDraft } from './plan-store';

interface Toast {
  text: string;
  tone: 'ok' | 'error';
  undo?: () => void;
}

@Component({
  selector: 'app-root',
  imports: [TradeForm, ResultPanel, PriceLadder, RiskTable, PlanList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class App {
  readonly store = inject(PlanStore);
  private readonly doc = inject(DOCUMENT);

  /** What the form loads (changes on Reset / Open). */
  readonly loaded = signal<Draft>(this.store.loadDraft() ?? blankDraft());
  /** What the user is typing right now. */
  readonly current = signal<Draft>(this.loaded());

  readonly errors = computed(() => validateTrade(this.current().input));
  readonly result = computed(() => (this.errors().length ? null : calculate(this.current().input)));

  readonly toast = signal<Toast | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => this.doc.documentElement.classList.toggle('dark', this.store.theme() === 'dark'));
  }

  onChanged(draft: Draft): void {
    this.current.set(draft);
    this.store.saveDraft(draft);
  }

  save(): void {
    const result = this.result();
    if (!result) {
      this.notify({ text: 'Fix the highlighted inputs before saving.', tone: 'error' });
      return;
    }
    const d = this.current();
    this.store.add(toPlan(d.symbol, d.currency, d.input, result));
    const err = this.store.storageError();
    this.notify(
      err
        ? { text: err, tone: 'error' }
        : { text: `Saved ${d.symbol.toUpperCase() || 'plan'}.`, tone: 'ok' },
    );
  }

  reset(): void {
    this.loaded.set(blankDraft());
  }

  open(plan: SavedPlan): void {
    this.loaded.set({
      symbol: plan.symbol,
      currency: plan.currency,
      input: structuredClone(plan.input),
    });
    this.notify({ text: `Loaded ${plan.symbol}.`, tone: 'ok' });
  }

  remove(plan: SavedPlan): void {
    this.store.remove(plan.id);
    this.notify({
      text: `Deleted ${plan.symbol}.`,
      tone: 'ok',
      undo: () => this.store.restore(plan),
    });
  }

  exportCsv(): void {
    const blob = new Blob([plansToCsv(this.store.plans())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement('a');
    a.href = url;
    a.download = `trade-plans-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  undo(): void {
    this.toast()?.undo?.();
    this.toast.set(null);
  }

  onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.save();
    }
  }

  private notify(toast: Toast): void {
    this.toast.set(toast);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), toast.undo ? 6000 : 3000);
  }
}
