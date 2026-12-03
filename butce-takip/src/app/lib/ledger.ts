/**
 * Pure, framework-free ledger logic. Every amount is an integer number of
 * cents so sums never drift (0.1 + 0.2 !== 0.3 in floating point).
 */

export type TxType = 'income' | 'expense';

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Groceries',
  'Transport',
  'Dining out',
  'Utilities',
  'Health',
  'Entertainment',
  'Shopping',
  'Other',
] as const;

export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Investments', 'Gifts', 'Other income'] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Transaction {
  id: string;
  type: TxType;
  /** Positive integer, in cents. */
  amount: number;
  category: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  note: string;
}

export type Budgets = Partial<Record<ExpenseCategory, number>>;

export interface Totals {
  income: number;
  expense: number;
  net: number;
  /** Share of income kept (net / income), null when there is no income. */
  savingsRate: number | null;
}

export interface Slice {
  key: string;
  value: number;
  share: number;
}

export interface MonthPoint {
  key: string;
  income: number;
  expense: number;
}

export interface BudgetLine {
  category: ExpenseCategory;
  budget: number;
  spent: number;
  ratio: number;
  state: 'ok' | 'warn' | 'over';
}

export interface TxFilter {
  query: string;
  type: TxType | 'all';
  category: string;
}

export const categoriesFor = (type: TxType): readonly string[] =>
  type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

/* ---------- months ---------- */

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const isIsoDate = (s: unknown): s is string =>
  typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

export const monthKey = (isoDate: string) => isoDate.slice(0, 7);

export function shiftMonth(key: string, by: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: style,
    year: style === 'long' ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* ---------- amounts ---------- */

/** "1,234.5" → 123450. Returns null for anything that is not a positive amount with ≤ 2 decimals. */
export function parseAmount(input: string): number | null {
  const s = input.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

/* ---------- aggregates ---------- */

export const inMonth = (txs: readonly Transaction[], key: string) => txs.filter((t) => monthKey(t.date) === key);

export function totals(txs: readonly Transaction[]): Totals {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  const net = income - expense;
  return { income, expense, net, savingsRate: income > 0 ? net / income : null };
}

/** Expense per category, biggest first. */
export function expenseByCategory(txs: readonly Transaction[]): Slice[] {
  const sums = new Map<string, number>();
  let total = 0;
  for (const t of txs) {
    if (t.type !== 'expense') continue;
    sums.set(t.category, (sums.get(t.category) ?? 0) + t.amount);
    total += t.amount;
  }
  return [...sums]
    .map(([key, value]) => ({ key, value, share: total ? value / total : 0 }))
    .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
}

/** Income and expense for the `count` months ending with `endKey` (oldest first). */
export function monthlySeries(txs: readonly Transaction[], endKey: string, count = 6): MonthPoint[] {
  const points = Array.from({ length: count }, (_, i) => ({ key: shiftMonth(endKey, i - count + 1), income: 0, expense: 0 }));
  const index = new Map(points.map((p, i) => [p.key, i]));
  for (const t of txs) {
    const i = index.get(monthKey(t.date));
    if (i === undefined) continue;
    points[i][t.type] += t.amount;
  }
  return points;
}

export function budgetLines(budgets: Budgets, txs: readonly Transaction[]): BudgetLine[] {
  const spent = new Map(expenseByCategory(txs).map((s) => [s.key, s.value]));
  return EXPENSE_CATEGORIES.filter((c) => (budgets[c] ?? 0) > 0).map((category) => {
    const budget = budgets[category]!;
    const s = spent.get(category) ?? 0;
    const ratio = s / budget;
    return { category, budget, spent: s, ratio, state: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok' };
  });
}

/** Newest first; ties keep the most recently added on top. */
export function filterTransactions(txs: readonly Transaction[], f: TxFilter): Transaction[] {
  const q = f.query.trim().toLowerCase();
  return txs
    .map((t, i) => ({ t, i }))
    .filter(
      ({ t }) =>
        (f.type === 'all' || t.type === f.type) &&
        (f.category === 'all' || t.category === f.category) &&
        (!q || t.note.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
    .map(({ t }) => t);
}

/* ---------- CSV ---------- */

const cell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** RFC 4180 CSV. Text cells that start with = + - @ are quoted so spreadsheets do not run them as formulas. */
export function toCsv(txs: readonly Transaction[]): string {
  const rows = [['Date', 'Type', 'Category', 'Amount', 'Note']];
  for (const t of txs) {
    const signed = (t.type === 'expense' ? -t.amount : t.amount) / 100;
    rows.push([t.date, t.type, t.category, signed.toFixed(2), t.note]);
  }
  return rows.map((r) => r.map((v, i) => (i === 3 ? v : cell(v))).join(',')).join('\r\n') + '\r\n';
}

/* ---------- persistence ---------- */

export function isTransaction(v: unknown): v is Transaction {
  if (!v || typeof v !== 'object') return false;
  const t = v as Record<string, unknown>;
  return (
    typeof t['id'] === 'string' &&
    (t['type'] === 'income' || t['type'] === 'expense') &&
    Number.isSafeInteger(t['amount']) &&
    (t['amount'] as number) > 0 &&
    typeof t['category'] === 'string' &&
    categoriesFor(t['type']).includes(t['category']) &&
    isIsoDate(t['date']) &&
    typeof t['note'] === 'string'
  );
}

/** Reads the saved ledger; broken JSON or invalid rows are dropped instead of crashing the app. */
export function parseLedger(raw: string | null): Transaction[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(isTransaction) : [];
  } catch {
    return [];
  }
}

export function parseBudgets(raw: string | null): Budgets {
  const out: Budgets = {};
  try {
    const v = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    for (const c of EXPENSE_CATEGORIES) {
      const n = v[c];
      if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) out[c] = n;
    }
  } catch {
    /* ignore */
  }
  return out;
}

/* ---------- sample data ---------- */

/** Deterministic pseudo-random generator so the demo looks the same on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** Six months of realistic sample data ending with the month of `today` (never in the future). */
export function sampleLedger(today: string): Transaction[] {
  const rand = rng(42);
  const end = monthKey(today);
  const out: Transaction[] = [];
  let n = 0;
  const add = (type: TxType, category: string, amount: number, date: string, note: string) => {
    if (date <= today) out.push({ id: `s${++n}`, type, category, amount, date, note });
  };
  const day = (key: string, d: number) => `${key}-${String(d).padStart(2, '0')}`;
  for (let i = 5; i >= 0; i--) {
    const key = shiftMonth(end, -i);
    const r = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100);
    add('income', 'Salary', 420000, day(key, 1), 'Monthly salary');
    add('expense', 'Housing', 145000, day(key, 2), 'Rent');
    add('expense', 'Utilities', r(90, 160), day(key, 5), 'Electricity & internet');
    if (i % 2 === 0) add('income', 'Freelance', r(300, 900), day(key, 14), 'Landing page project');
    for (const d of [3, 10, 17, 24]) add('expense', 'Groceries', r(60, 140), day(key, d), 'Supermarket');
    add('expense', 'Transport', r(45, 80), day(key, 4), 'Transit pass');
    add('expense', 'Dining out', r(25, 70), day(key, 8), 'Dinner with friends');
    add('expense', 'Dining out', r(10, 30), day(key, 19), 'Coffee & lunch');
    add('expense', 'Entertainment', r(12, 40), day(key, 12), 'Cinema');
    add('expense', 'Shopping', r(30, 220), day(key, 21), 'Clothes');
    if (rand() > 0.5) add('expense', 'Health', r(20, 90), day(key, 26), 'Pharmacy');
    add('income', 'Investments', r(15, 45), day(key, 28), 'Dividends');
  }
  return out;
}

export const SAMPLE_BUDGETS: Budgets = {
  Groceries: 50000,
  'Dining out': 12000,
  Transport: 8000,
  Shopping: 15000,
  Entertainment: 5000,
};
