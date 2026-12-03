import { Injectable, computed, effect, signal } from '@angular/core';
import {
  Budgets,
  ExpenseCategory,
  SAMPLE_BUDGETS,
  Transaction,
  TxFilter,
  budgetLines,
  expenseByCategory,
  filterTransactions,
  inMonth,
  monthKey,
  monthlySeries,
  parseBudgets,
  parseLedger,
  sampleLedger,
  shiftMonth,
  todayIso,
  totals,
  toCsv,
} from './lib/ledger';
import { CURRENCIES, Currency } from './lib/format';

export const KEYS = {
  ledger: 'butce-takip:ledger',
  budgets: 'butce-takip:budgets',
  currency: 'butce-takip:currency',
  theme: 'butce-takip:theme',
} as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked (private mode): the app still works for this visit */
  }
}

/**
 * Single source of truth. The ledger, budgets and settings are writable
 * signals; totals, charts and budget bars are `computed` from them, and
 * `effect`s persist every change to localStorage.
 */
@Injectable({ providedIn: 'root' })
export class LedgerStore {
  readonly today = todayIso();

  readonly transactions = signal<Transaction[]>(parseLedger(read(KEYS.ledger)));
  readonly budgets = signal<Budgets>(parseBudgets(read(KEYS.budgets)));
  readonly currency = signal<Currency>(this.initialCurrency());
  readonly dark = signal<boolean>(this.initialDark());
  readonly month = signal<string>(monthKey(this.today));
  readonly filter = signal<TxFilter>({ query: '', type: 'all', category: 'all' });
  /** Last deleted transaction, kept so the user can undo. */
  readonly lastDeleted = signal<Transaction | null>(null);

  readonly monthTxs = computed(() => inMonth(this.transactions(), this.month()));
  readonly totals = computed(() => totals(this.monthTxs()));
  readonly prevTotals = computed(() => totals(inMonth(this.transactions(), shiftMonth(this.month(), -1))));
  readonly breakdown = computed(() => expenseByCategory(this.monthTxs()));
  /** Chart window: the last 6 months up to today, sliding back only when an older month is selected. */
  readonly series = computed(() => {
    const now = monthKey(this.today);
    const end = this.month() > shiftMonth(now, -6) ? now : this.month();
    return monthlySeries(this.transactions(), end, 6);
  });
  readonly budgetLines = computed(() => budgetLines(this.budgets(), this.monthTxs()));
  readonly visible = computed(() => filterTransactions(this.monthTxs(), this.filter()));
  readonly isCurrentMonth = computed(() => this.month() === monthKey(this.today));

  constructor() {
    effect(() => write(KEYS.ledger, JSON.stringify(this.transactions())));
    effect(() => write(KEYS.budgets, JSON.stringify(this.budgets())));
    effect(() => write(KEYS.currency, this.currency()));
    effect(() => {
      const dark = this.dark();
      document.documentElement.classList.toggle('dark', dark);
      write(KEYS.theme, dark ? 'dark' : 'light');
    });
  }

  save(tx: Omit<Transaction, 'id'>, id?: string) {
    if (id) {
      this.transactions.update((all) => all.map((t) => (t.id === id ? { ...tx, id } : t)));
    } else {
      this.transactions.update((all) => [...all, { ...tx, id: newId() }]);
    }
    this.lastDeleted.set(null);
    this.month.set(monthKey(tx.date));
  }

  remove(id: string) {
    const tx = this.transactions().find((t) => t.id === id);
    if (!tx) return;
    this.transactions.update((all) => all.filter((t) => t.id !== id));
    this.lastDeleted.set(tx);
  }

  undo() {
    const tx = this.lastDeleted();
    if (!tx) return;
    this.transactions.update((all) => [...all, tx]);
    this.lastDeleted.set(null);
  }

  setBudget(category: ExpenseCategory, cents: number | null) {
    this.budgets.update((b) => {
      const next = { ...b };
      if (cents && cents > 0) next[category] = cents;
      else delete next[category];
      return next;
    });
  }

  goMonth(by: number) {
    const next = shiftMonth(this.month(), by);
    if (next <= monthKey(this.today) || by < 0) this.month.set(next);
  }

  loadSample() {
    this.transactions.set(sampleLedger(this.today));
    this.budgets.set({ ...SAMPLE_BUDGETS });
    this.month.set(monthKey(this.today));
    this.lastDeleted.set(null);
  }

  clearAll() {
    this.transactions.set([]);
    this.budgets.set({});
    this.lastDeleted.set(null);
  }

  /** CSV of the transactions currently listed (month + filters). */
  csv(): string {
    return toCsv(this.visible());
  }

  private initialCurrency(): Currency {
    const c = read(KEYS.currency);
    return (CURRENCIES as readonly string[]).includes(c ?? '') ? (c as Currency) : 'USD';
  }

  private initialDark(): boolean {
    const t = read(KEYS.theme);
    if (t) return t === 'dark';
    try {
      return matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  }
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
}
