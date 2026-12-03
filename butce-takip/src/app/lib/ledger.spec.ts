import {
  Transaction,
  budgetLines,
  expenseByCategory,
  filterTransactions,
  monthlySeries,
  parseAmount,
  parseBudgets,
  parseLedger,
  sampleLedger,
  shiftMonth,
  toCsv,
  totals,
} from './ledger';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36),
  type: 'expense',
  amount: 1000,
  category: 'Groceries',
  date: '2026-12-01',
  note: '',
  ...p,
});

describe('parseAmount', () => {
  it('converts decimal input to integer cents', () => {
    expect(parseAmount('12')).toBe(1200);
    expect(parseAmount('12.5')).toBe(1250);
    expect(parseAmount(' 1,234.56 ')).toBe(123456);
    expect(parseAmount('0.1')).toBe(10);
  });
  it('rejects zero, negatives, text and too many decimals', () => {
    for (const bad of ['', '0', '0.00', '-5', 'abc', '1.234', '1e3', '.5']) expect(parseAmount(bad)).toBeNull();
  });
});

describe('shiftMonth', () => {
  it('crosses year boundaries', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-06', -5)).toBe('2026-01');
  });
});

describe('totals', () => {
  it('sums income and expense in cents without float drift', () => {
    const t = totals([tx({ type: 'income', amount: 10, category: 'Salary' }), tx({ type: 'income', amount: 20, category: 'Salary' }), tx({ amount: 5 })]);
    expect(t).toEqual({ income: 30, expense: 5, net: 25, savingsRate: 25 / 30 });
  });
  it('has no savings rate without income', () => {
    expect(totals([tx({})]).savingsRate).toBeNull();
    expect(totals([])).toEqual({ income: 0, expense: 0, net: 0, savingsRate: null });
  });
});

describe('expenseByCategory', () => {
  it('groups expenses only, biggest first with shares', () => {
    const s = expenseByCategory([
      tx({ category: 'Groceries', amount: 100 }),
      tx({ category: 'Housing', amount: 300 }),
      tx({ category: 'Groceries', amount: 100 }),
      tx({ type: 'income', category: 'Salary', amount: 9999 }),
    ]);
    expect(s.map((x) => [x.key, x.value])).toEqual([
      ['Housing', 300],
      ['Groceries', 200],
    ]);
    expect(s[0].share).toBeCloseTo(0.6);
  });
});

describe('monthlySeries', () => {
  it('returns N months oldest first, with empty months as zero', () => {
    const s = monthlySeries([tx({ date: '2026-12-03', amount: 50 }), tx({ date: '2026-10-09', type: 'income', category: 'Salary', amount: 70 }), tx({ date: '2025-01-01' })], '2026-12', 3);
    expect(s).toEqual([
      { key: '2026-10', income: 70, expense: 0 },
      { key: '2026-11', income: 0, expense: 0 },
      { key: '2026-12', income: 0, expense: 50 },
    ]);
  });
});

describe('budgetLines', () => {
  it('marks ok / warn (≥80%) / over', () => {
    const lines = budgetLines({ Groceries: 1000, Housing: 1000, Transport: 1000 }, [
      tx({ category: 'Groceries', amount: 500 }),
      tx({ category: 'Housing', amount: 850 }),
      tx({ category: 'Transport', amount: 1200 }),
    ]);
    expect(lines.map((l) => [l.category, l.state])).toEqual([
      ['Housing', 'warn'],
      ['Groceries', 'ok'],
      ['Transport', 'over'],
    ]);
  });
});

describe('filterTransactions', () => {
  const list = [
    tx({ id: 'a', date: '2026-12-01', note: 'Supermarket' }),
    tx({ id: 'b', date: '2026-12-05', type: 'income', category: 'Salary', note: 'Pay' }),
    tx({ id: 'c', date: '2026-12-05', category: 'Dining out', note: 'Pizza' }),
  ];
  it('sorts newest first, latest added first on the same day', () => {
    expect(filterTransactions(list, { query: '', type: 'all', category: 'all' }).map((t) => t.id)).toEqual(['c', 'b', 'a']);
  });
  it('filters by type, category and search text', () => {
    expect(filterTransactions(list, { query: '', type: 'income', category: 'all' }).map((t) => t.id)).toEqual(['b']);
    expect(filterTransactions(list, { query: '', type: 'all', category: 'Dining out' }).map((t) => t.id)).toEqual(['c']);
    expect(filterTransactions(list, { query: 'SUPER', type: 'all', category: 'all' }).map((t) => t.id)).toEqual(['a']);
  });
});

describe('toCsv', () => {
  it('writes signed amounts and escapes quotes, commas and formula-like text', () => {
    const csv = toCsv([
      tx({ date: '2026-12-01', amount: 1250, note: 'Milk, "organic"' }),
      tx({ date: '2026-12-02', type: 'income', category: 'Salary', amount: 100000, note: '=HYPERLINK("x")' }),
    ]);
    expect(csv.split('\r\n')).toEqual([
      'Date,Type,Category,Amount,Note',
      '2026-12-01,expense,Groceries,-12.50,"Milk, ""organic"""',
      '2026-12-02,income,Salary,1000.00,"=HYPERLINK(""x"")"',
      '',
    ]);
  });
});

describe('parseLedger / parseBudgets', () => {
  it('survives broken storage and drops invalid rows', () => {
    expect(parseLedger(null)).toEqual([]);
    expect(parseLedger('{oops')).toEqual([]);
    expect(parseLedger('{"a":1}')).toEqual([]);
    const good = tx({ id: 'ok' });
    const rows = [good, { ...good, amount: -1 }, { ...good, category: 'Salary' }, { ...good, date: '2026-13-01' }, null];
    expect(parseLedger(JSON.stringify(rows))).toEqual([good]);
  });
  it('keeps only known categories with positive integer budgets', () => {
    expect(parseBudgets('{"Groceries":5000,"Rocket":1,"Housing":-3,"Transport":1.5}')).toEqual({ Groceries: 5000 });
    expect(parseBudgets('nope')).toEqual({});
  });
});

describe('sampleLedger', () => {
  it('is deterministic, valid, and never in the future', () => {
    const a = sampleLedger('2026-12-03');
    expect(a).toEqual(sampleLedger('2026-12-03'));
    expect(parseLedger(JSON.stringify(a))).toHaveLength(a.length);
    expect(a.every((t) => t.date <= '2026-12-03')).toBe(true);
    expect(new Set(a.map((t) => t.date.slice(0, 7))).size).toBe(6);
  });
});
