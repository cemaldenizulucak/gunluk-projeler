import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { FILTERS_KEY, THEME_KEY } from './dashboard-store';

function q<T extends Element = HTMLElement>(root: HTMLElement, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el;
}

function button(root: HTMLElement, text: string): HTMLButtonElement {
  const btn = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text));
  if (!btn) throw new Error(`no button ${text}`);
  return btn;
}

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  async function create() {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  const kpiValues = () => [...el.querySelectorAll('[data-testid="kpi-value"]')].map((e) => e.textContent?.trim());
  const rowCount = () => q(el, '[data-testid="row-count"]').textContent!.trim();

  it('renders four KPI cards, charts and the orders table', async () => {
    await create();
    expect(kpiValues()).toHaveLength(4);
    expect(kpiValues()[0]).toMatch(/^\$[\d,]+$/);
    expect(el.querySelector('app-line-chart svg')).toBeTruthy();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(10);
    expect(q(el, '[data-testid="period"]').textContent).toContain('previous 30 days');
  });

  it('changing the period recalculates everything and is saved', async () => {
    await create();
    const before = rowCount();
    const radio = q<HTMLInputElement>(el, 'input[value="7d"]');
    radio.click();
    await fixture.whenStable();
    expect(rowCount()).not.toBe(before);
    expect(JSON.parse(localStorage.getItem(FILTERS_KEY)!).range).toBe('7d');
  });

  it('region filter narrows the table and can be reset', async () => {
    await create();
    const all = parseInt(rowCount().replace(/,/g, ''));
    const sel = q<HTMLSelectElement>(el, '#region');
    sel.value = 'Middle East';
    sel.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const some = parseInt(rowCount().replace(/,/g, ''));
    expect(some).toBeLessThan(all);
    expect([...el.querySelectorAll('tbody td:nth-child(4)')].every((td) => td.textContent?.trim() === 'Middle East')).toBe(true);
    button(el, 'Reset filters').click();
    await fixture.whenStable();
    expect(parseInt(rowCount().replace(/,/g, ''))).toBe(all);
  });

  it('search shows an empty state and sorting by amount works', async () => {
    await create();
    const input = q<HTMLInputElement>(el, '#order-search');
    input.value = 'zzzz-no-match';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.textContent).toContain('No orders match');
    button(el, 'Clear search').click();
    await fixture.whenStable();
    button(el, 'Amount').click();
    await fixture.whenStable();
    const amounts = [...el.querySelectorAll('tbody td:nth-child(7)')].map((td) => Number(td.textContent!.replace(/[$,]/g, '')));
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(q(el, 'th[aria-sort="descending"]').textContent).toContain('Amount');
  });

  it('pagination moves between pages', async () => {
    await create();
    expect(q(el, '[data-testid="page-info"]').textContent).toContain('Page 1 of');
    button(el, 'Next').click();
    await fixture.whenStable();
    expect(q(el, '[data-testid="page-info"]').textContent).toContain('Page 2 of');
  });

  it('chart is keyboard accessible', async () => {
    await create();
    const svg = q(el, 'app-line-chart svg');
    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await fixture.whenStable();
    expect(q(el, '[data-testid="chart-tooltip"]').textContent).toContain('Nov 30, 2026');
  });

  it('theme toggles with T and is remembered', async () => {
    await create();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }));
    await fixture.whenStable();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('restores saved filters on load', async () => {
    localStorage.setItem(FILTERS_KEY, JSON.stringify({ range: '90d', region: 'Europe', channel: 'all' }));
    await create();
    expect(q<HTMLInputElement>(el, 'input[value="90d"]').checked).toBe(true);
    expect(q<HTMLSelectElement>(el, '#region').value).toBe('Europe');
  });
});
