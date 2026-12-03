import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { KEYS } from './store';
import { monthKey, monthLabel, shiftMonth, todayIso } from './lib/ledger';

const q = <T extends Element = HTMLElement>(root: HTMLElement, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el;
};
const button = (root: HTMLElement, text: string): HTMLButtonElement => {
  const b = [...root.querySelectorAll('button')].find((x) => x.textContent?.trim().startsWith(text));
  if (!b) throw new Error(`no button ${text}`);
  return b;
};

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  const today = todayIso();

  async function create() {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }
  const stable = () => fixture.whenStable();
  const type = async (sel: string, value: string) => {
    const input = q<HTMLInputElement>(el, sel);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await stable();
  };
  const kpis = () => [...el.querySelectorAll('[data-testid="kpi"]')].map((e) => e.textContent!.trim());
  const rows = () => [...el.querySelectorAll('[data-testid="tx-row"]')].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('shows the welcome card and empty states with no data', async () => {
    await create();
    expect(el.querySelector('[data-testid="welcome"]')).toBeTruthy();
    expect(q(el, '[data-testid="month"]').textContent).toContain(monthLabel(monthKey(today)));
    expect(el.textContent).toContain('Nothing recorded this month.');
    expect(el.textContent).toContain('No expenses this month yet.');
    expect(kpis()[0]).toBe('$0.00');
  });

  it('validates the form, adds an expense and saves it to localStorage', async () => {
    await create();
    q<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit'));
    await stable();
    expect(el.textContent).toContain('Enter an amount.');

    await type('#amount', '12.345');
    expect(el.textContent).toContain('max 2 decimals');

    await type('#amount', '42.50');
    await type('#note', 'Weekly shop');
    q<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit'));
    await stable();

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Weekly shop');
    expect(rows()[0]).toContain('−$42.50');
    expect(kpis()[1]).toBe('$42.50');
    expect(q<HTMLInputElement>(el, '#amount').value).toBe('');
    const saved = JSON.parse(localStorage.getItem(KEYS.ledger)!);
    expect(saved[0]).toMatchObject({ type: 'expense', amount: 4250, category: 'Groceries', note: 'Weekly shop', date: today });
  });

  it('switching to income swaps the category list', async () => {
    await create();
    [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((r) => r.getAttribute('value') === 'income')!.click();
    await stable();
    const options = [...q<HTMLSelectElement>(el, '#category').options].map((o) => o.value);
    expect(options[0]).toBe('Salary');
    expect(options).not.toContain('Groceries');
  });

  it('loads sample data, edits, deletes and undoes', async () => {
    await create();
    button(el, 'Load sample data').click();
    await stable();
    expect(el.querySelector('[data-testid="welcome"]')).toBeNull();
    const before = rows().length;
    expect(before).toBeGreaterThan(0);

    // Edit the first row's amount
    q<HTMLButtonElement>(el, '[data-testid="tx-row"] button[aria-label^="Edit"]').click();
    await stable();
    expect(el.textContent).toContain('Edit transaction');
    await type('#amount', '1.00');
    q<HTMLFormElement>(el, 'form').dispatchEvent(new Event('submit'));
    await stable();
    expect(el.textContent).toContain('New transaction');
    expect(rows().some((r) => r.includes('$1.00'))).toBe(true);

    // Delete, then undo
    q<HTMLButtonElement>(el, '[data-testid="tx-row"] button[aria-label^="Delete"]').click();
    await stable();
    expect(rows()).toHaveLength(before - 1);
    button(el, 'Undo').click();
    await stable();
    expect(rows()).toHaveLength(before);
  });

  it('filters the list and navigates months with buttons and the chart', async () => {
    await create();
    button(el, 'Load sample data').click();
    await stable();
    const sel = q<HTMLSelectElement>(el, '#ftype');
    sel.value = 'income';
    sel.dispatchEvent(new Event('change'));
    await stable();
    expect(rows().every((r) => r.includes('+$'))).toBe(true);

    q<HTMLButtonElement>(el, 'button[aria-label="Previous month"]').click();
    await stable();
    const prev = shiftMonth(monthKey(today), -1);
    expect(q(el, '[data-testid="month"]').textContent).toContain(monthLabel(prev));
    expect(q<HTMLButtonElement>(el, 'button[aria-label="Next month"]').disabled).toBe(false);

    const groups = el.querySelectorAll('app-month-bars g');
    groups[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await stable();
    expect(q(el, '[data-testid="month"]').textContent).toContain(monthLabel(shiftMonth(monthKey(today), -5)));
  });

  it('budgets show over-limit warnings', async () => {
    localStorage.setItem(KEYS.budgets, JSON.stringify({ Groceries: 1000 }));
    localStorage.setItem(KEYS.ledger, JSON.stringify([{ id: 'x', type: 'expense', amount: 1500, category: 'Groceries', date: today, note: '' }]));
    await create();
    expect(el.textContent).toContain('Over by $5.00');
    expect(q(el, '[role="progressbar"]').getAttribute('aria-valuenow')).toBe('150');
  });

  it('currency and theme are remembered', async () => {
    await create();
    const cur = q<HTMLSelectElement>(el, '#currency');
    cur.value = 'EUR';
    cur.dispatchEvent(new Event('change'));
    q<HTMLButtonElement>(el, 'button[title^="Toggle theme"]').click();
    await stable();
    expect(kpis()[0]).toBe('€0.00');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.currency)).toBe('EUR');
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
