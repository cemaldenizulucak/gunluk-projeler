import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { defaultState, toHash } from './lib/state';
import { KEYS } from './storage';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const text = (sel: string) => q(sel).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const stable = () => fixture.whenStable();
  const typeInto = async (sel: string, value: string) => {
    const input = q<HTMLInputElement>(sel);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await stable();
  };
  const click = async (target: string | Element) => {
    (typeof target === 'string' ? q(target) : (target as HTMLElement)).click();
    await stable();
  };
  const button = (label: string | RegExp) => {
    const b = [...el.querySelectorAll('button')].find((x) =>
      typeof label === 'string'
        ? x.textContent?.trim() === label || x.getAttribute('aria-label') === label
        : label.test(x.textContent ?? ''),
    );
    if (!b) throw new Error(`button not found: ${label}`);
    return b;
  };

  const known = {
    ...defaultState(),
    principal: 200_000,
    annualRate: 6,
    years: 30,
    startMonth: '2027-01',
  };

  async function create() {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await stable();
  }

  beforeEach(async () => {
    localStorage.clear();
    history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('shows the payment, interest and payoff for the saved loan', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    expect(text('[data-testid="payment"]')).toBe('$1,199.10');
    expect(text('[data-testid="payoff"]')).toBe('Dec 2056');
    expect(el.querySelectorAll('[data-testid="year-row"]')).toHaveLength(30);
    expect(text('[data-testid="sensitivity"]')).toContain('6% (now)');
  });

  it('recalculates live as the amount changes and saves it', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    await typeInto('#principal', '100000');
    expect(text('[data-testid="payment"]')).toBe('$599.55');
    expect(JSON.parse(localStorage.getItem(KEYS.state)!).principal).toBe(100000);
  });

  it('shows field errors and keeps the last valid result', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    await typeInto('#annualRate', '75');
    expect(text('#annualRate-err')).toBe('Interest rate must be at most 60.');
    expect(q('#annualRate').getAttribute('aria-invalid')).toBe('true');
    expect(q('[data-testid="invalid"]')).toBeTruthy();
    expect(text('[data-testid="payment"]')).toBe('$1,199.10');
    expect(q<HTMLButtonElement>('[data-testid="share"]').disabled).toBe(true);

    await typeInto('#annualRate', '');
    expect(text('#annualRate-err')).toBe('Interest rate is required.');
    await typeInto('#annualRate', '6');
    expect(el.querySelector('[data-testid="invalid"]')).toBeNull();
  });

  it('term chips set the term', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    await click(button('15 yrs'));
    expect(q<HTMLInputElement>('#years').value).toBe('15');
    expect(text('[data-testid="payoff"]')).toBe('Dec 2041');
    expect(button('15 yrs').getAttribute('aria-pressed')).toBe('true');
  });

  it('a monthly extra shows the interest and time saved', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    expect(el.querySelector('[data-testid="savings"]')).toBeNull();
    await typeInto('#monthlyExtra', '200');
    expect(text('[data-testid="savings"]')).toMatch(
      /save \$[\d,]+ in interest and finish 9 yrs early/,
    );
    expect(text('[data-testid="payoff"]')).toBe('Dec 2047');
    expect(text('[data-testid="readout"]')).toContain('Hover the chart');
  });

  it('one-time payments can be added, validated and removed; pay-less mode lowers the payment', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    await click('#add-lump');
    expect(el.querySelectorAll('[data-testid="lump-row"]')).toHaveLength(1);
    await typeInto('#lump-month-0', '12');
    await typeInto('#lump-amount-0', '50000');
    expect(q('[data-testid="savings"]')).toBeTruthy();

    await click(q('input[value="lower"]'));
    expect(text('[data-testid="payoff"]')).toBe('Dec 2056');
    expect(text('[data-testid="last-payment"]')).toMatch(/Falls to \$89\d\.\d\d/);
    expect(text('[data-testid="savings"]')).toContain('cut the payment by');

    await typeInto('#lump-month-0', '999');
    expect(el.textContent).toContain('Month must be within the 360-month term.');
    expect(q('[data-testid="invalid"]')).toBeTruthy();

    await click(button('Remove one-time payment 1'));
    expect(el.querySelectorAll('[data-testid="lump-row"]')).toHaveLength(0);
    expect(el.querySelector('[data-testid="invalid"]')).toBeNull();
  });

  it('expands a year to show its monthly rows, and expand all', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify({ ...known, years: 2 }));
    await create();
    const toggle = q('[data-testid="year-row"] button');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelectorAll('[data-testid="month-row"]')).toHaveLength(12);
    await click('[data-testid="toggle-all"]');
    expect(el.querySelectorAll('[data-testid="month-row"]')).toHaveLength(24);
    expect(text('[data-testid="toggle-all"]')).toBe('Collapse all');
  });

  it('the chart reads values with the keyboard', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    const chart = q('[data-testid="chart"]');
    chart.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await stable();
    expect(text('[data-testid="readout"]')).toContain('Start');
    chart.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await stable();
    expect(text('[data-testid="readout"]')).toContain('Payment 12 · Dec 2027');
    chart.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await stable();
    expect(text('[data-testid="readout"]')).toContain('Payment 360');
    expect(text('[data-testid="readout"]')).toContain('balance $0');
  });

  it('saves, compares, loads and deletes scenarios', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify(known));
    await create();
    expect(q('[data-testid="no-scenarios"]')).toBeTruthy();
    await typeInto('#sc-name', '30 years');
    await click(button('Save'));
    await click(button('15 yrs'));
    await typeInto('#sc-name', '15 years');
    await click(button('Save'));

    const table = text('[data-testid="scenario-table"]');
    expect(table).toContain('30 years');
    expect(table).toMatch(/15 years lowest interest/);
    expect(JSON.parse(localStorage.getItem(KEYS.scenarios)!)).toHaveLength(2);

    await click(button('Load 30 years'));
    expect(q<HTMLInputElement>('#years').value).toBe('30');
    expect(text('[data-testid="payment"]')).toBe('$1,199.10');
    expect(text('[data-testid="toast"]')).toContain('Loaded “30 years”');

    await click(button('Delete 15 years'));
    expect(text('[data-testid="scenario-table"]')).not.toContain('15 years');
  });

  it('ignores corrupted storage and falls back to defaults', async () => {
    localStorage.setItem(KEYS.state, '{not json');
    localStorage.setItem(KEYS.scenarios, JSON.stringify([{ id: 1 }]));
    await create();
    expect(q<HTMLInputElement>('#principal').value).toBe('300000');
    expect(text('[data-testid="payment"]')).toBe('$1,896.20');
    expect(q('[data-testid="no-scenarios"]')).toBeTruthy();
  });

  it('opens a share link and copies one', async () => {
    history.replaceState(null, '', '/' + toHash({ ...known, currency: 'EUR', monthlyExtra: 100 }));
    await create();
    expect(q('[data-testid="from-link"]')).toBeTruthy();
    expect(text('[data-testid="payment"]')).toBe('€1,199.10');
    expect(q<HTMLInputElement>('#monthlyExtra').value).toBe('100');
    expect(location.hash).toBe('');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await click('[data-testid="share"]');
    expect(writeText.mock.calls[0][0]).toContain('#p=200000&r=6&y=30&s=2027-01&x=100');
    expect(text('[data-testid="toast"]')).toBe('Share link copied.');
  });

  it('tells the user when a share link is broken', async () => {
    history.replaceState(null, '', '/#p=oops');
    await create();
    expect(text('[data-testid="toast"]')).toContain('share link was not valid');
  });

  it('toggles and remembers the theme', async () => {
    await create();
    await click('[data-testid="theme"]');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
    await click('[data-testid="theme"]');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
