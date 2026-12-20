import { Component, WritableSignal, computed, effect, signal, viewChild } from '@angular/core';
import { LoanForm } from './components/loan-form/loan-form';
import { BalanceChart } from './components/balance-chart/balance-chart';
import { ScheduleTable } from './components/schedule-table/schedule-table';
import { Scenarios } from './components/scenarios/scenarios';
import { amortize, hasExtras, rateSensitivity, savings, withoutExtras } from './lib/loan';
import {
  LoanState,
  Scenario,
  defaultState,
  fromHash,
  parseScenarios,
  parseState,
  toHash,
} from './lib/state';
import { duration, money, monthLabel } from './lib/format';
import { KEYS, readJson, writeJson } from './storage';

@Component({
  selector: 'app-root',
  imports: [LoanForm, BalanceChart, ScheduleTable, Scenarios],
  templateUrl: './app.html',
})
export class App {
  private readonly formRef = viewChild.required(LoanForm);

  /** Where the first state came from, so the user knows a share link was applied. */
  readonly source: 'link' | 'saved' | 'default';
  readonly initial: LoanState;
  /** Last valid state from the form. Results keep showing it while a field is being fixed. */
  readonly state: WritableSignal<LoanState>;
  readonly valid = signal(true);
  readonly scenarios = signal<Scenario[]>(parseScenarios(readJson(KEYS.scenarios)));
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly base = computed(() => amortize(withoutExtras(this.state())));
  readonly extras = computed(() => hasExtras(this.state()));
  readonly plan = computed(() => (this.extras() ? amortize(this.state()) : this.base()));
  readonly saved = computed(() => savings(this.base(), this.plan()));
  readonly sensitivity = computed(() => {
    const s = this.state();
    return rateSensitivity(s.principal, s.annualRate, s.years);
  });
  readonly split = computed(() => {
    const p = this.plan();
    const total = this.state().principal + p.totalInterest;
    return { principalPct: total ? (this.state().principal / total) * 100 : 100 };
  });

  readonly m = (v: number, cents = true) => money(v, this.state().currency, cents);
  readonly monthLabel = monthLabel;
  readonly duration = duration;

  constructor() {
    const fromLink = fromHash(location.hash);
    const fromStorage = parseState(readJson(KEYS.state));
    this.source = fromLink ? 'link' : fromStorage ? 'saved' : 'default';
    this.initial = fromLink ?? fromStorage ?? defaultState();
    this.state = signal(this.initial);
    if (fromLink) history.replaceState(null, '', location.pathname + location.search);
    else if (location.hash)
      this.showToast('That share link was not valid, so your last loan was loaded.');

    effect(() => {
      writeJson(KEYS.state, this.state());
    });
    effect(() => {
      document.documentElement.classList.toggle('dark', this.dark());
    });
  }

  onChange(s: LoanState): void {
    this.state.set(s);
  }

  toggleTheme(): void {
    this.dark.update((d) => !d);
    try {
      localStorage.setItem(KEYS.theme, this.dark() ? 'dark' : 'light');
    } catch {
      /* storage blocked: theme still switches for this visit */
    }
  }

  async share(): Promise<void> {
    const url = location.origin + location.pathname + toHash(this.state());
    try {
      await navigator.clipboard.writeText(url);
      this.showToast('Share link copied.');
    } catch {
      history.replaceState(null, '', toHash(this.state()));
      this.showToast('Copy was blocked: the link is now in the address bar.');
    }
  }

  saveScenario(name: string): void {
    const next = [...this.scenarios(), { id: crypto.randomUUID(), name, state: this.state() }];
    this.scenarios.set(next);
    this.showToast(
      writeJson(KEYS.scenarios, next)
        ? `Saved “${name}”.`
        : 'Saved for this visit only: browser storage is blocked.',
    );
  }

  loadScenario(s: Scenario): void {
    this.formRef().load(s.state);
    this.state.set(s.state);
    this.showToast(`Loaded “${s.name}”.`);
  }

  removeScenario(id: string): void {
    const next = this.scenarios().filter((s) => s.id !== id);
    this.scenarios.set(next);
    writeJson(KEYS.scenarios, next);
  }

  reset(): void {
    const d = defaultState();
    this.formRef().load(d);
    this.state.set(d);
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }
}
