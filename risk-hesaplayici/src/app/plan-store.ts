import { Injectable, computed, signal } from '@angular/core';
import { MAX_PLANS, SavedPlan, isInput, parsePlans } from './lib/history';
import { DEFAULT_INPUT, TradeInput } from './lib/risk';

export const PLANS_KEY = 'risk-calculator.plans';
export const DRAFT_KEY = 'risk-calculator.draft';
export const THEME_KEY = 'risk-calculator.theme';

export type Theme = 'light' | 'dark';

/** What the form edits: the trade numbers plus a label and display currency. */
export interface Draft {
  symbol: string;
  currency: string;
  input: TradeInput;
}

export const CURRENCIES = ['USD', 'EUR', 'TRY', 'GBP'] as const;

export function blankDraft(): Draft {
  return { symbol: 'BTC', currency: 'USD', input: structuredClone(DEFAULT_INPUT) };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saved plans, the autosaved draft and the theme, as signals backed by localStorage. */
@Injectable({ providedIn: 'root' })
export class PlanStore {
  private readonly _plans = signal<SavedPlan[]>(parsePlans(read(PLANS_KEY)));
  readonly plans = computed(() =>
    [...this._plans()].sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
  );
  readonly storageError = signal<string | null>(null);
  readonly theme = signal<Theme>(this.initialTheme());

  loadDraft(): Draft | null {
    try {
      const d = JSON.parse(read(DRAFT_KEY) ?? 'null') as Draft | null;
      const ok =
        !!d && typeof d.symbol === 'string' && typeof d.currency === 'string' && isInput(d.input);
      return ok ? d : null;
    } catch {
      return null;
    }
  }

  saveDraft(draft: Draft): void {
    this.write(DRAFT_KEY, JSON.stringify(draft), false);
  }

  add(plan: SavedPlan): void {
    this.setPlans([plan, ...this._plans()].slice(0, MAX_PLANS));
  }

  remove(id: string): void {
    this.setPlans(this._plans().filter((p) => p.id !== id));
  }

  restore(plan: SavedPlan): void {
    if (!this._plans().some((p) => p.id === plan.id)) this.setPlans([plan, ...this._plans()]);
  }

  clear(): void {
    this.setPlans([]);
  }

  toggleTheme(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    this.write(THEME_KEY, next, false);
  }

  private setPlans(plans: SavedPlan[]): void {
    this._plans.set(plans);
    this.write(PLANS_KEY, JSON.stringify(plans), true);
  }

  private write(key: string, value: string, report: boolean): void {
    try {
      localStorage.setItem(key, value);
      if (report) this.storageError.set(null);
    } catch {
      if (report)
        this.storageError.set('Could not save in this browser (storage is full or blocked).');
    }
  }

  private initialTheme(): Theme {
    const saved = read(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
