import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';
import { DRAFT_KEY, PLANS_KEY } from './plan-store';

function q<T extends Element = HTMLElement>(root: HTMLElement, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el;
}

function type(el: HTMLInputElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input'));
  el.dispatchEvent(new Event('blur'));
}

function button(root: HTMLElement, text: string): HTMLButtonElement {
  const btn = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!btn) throw new Error(`no button ${text}`);
  return btn;
}

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  const text = (sel: string) => q(el, sel).textContent?.trim();

  it('shows a sized position for the default setup', () => {
    expect(text('h1')).toContain('Position Size');
    expect(text('[data-testid="direction"]')).toBe('long');
    expect(text('[data-testid="qty"]')).toBe('19.617');
    expect(text('[data-testid="risk-amount"]')).toBe('$100.00');
    expect(text('[data-testid="rr"]')).toBe('1 : 1.94');
    expect(el.querySelector('[data-testid="empty-plans"]')).not.toBeNull();
  });

  it('recalculates live and flips to short when the stop moves above entry', async () => {
    type(q(el, '#stop'), '110');
    await fixture.whenStable();
    // Target 110 is now on the wrong side → validation message instead of a result.
    expect(el.querySelector('[data-testid="empty-result"]')).not.toBeNull();
    expect(text('[data-testid="rule-errors"]')).toContain(
      'Target 1 must be below the entry for a short.',
    );

    type(q(el, '[aria-label="Target 1 price"]'), '80');
    type(q(el, '#feePct'), '0');
    type(q(el, '#qtyStep'), '0');
    await fixture.whenStable();
    expect(text('[data-testid="direction"]')).toBe('short');
    expect(text('[data-testid="qty"]')).toBe('10');
    expect(text('[data-testid="rr"]')).toBe('1 : 2.00');
  });

  it('switches to a fixed risk amount', async () => {
    q<HTMLInputElement>(el, 'input[type="radio"][value="amount"]').click();
    type(q(el, '#riskValue'), '250');
    await fixture.whenStable();
    expect(text('[data-testid="risk-amount"]')).toBe('$250.00');
  });

  it('adds and removes targets while keeping the split at 100 %', async () => {
    button(el, '+ Add target').click();
    await fixture.whenStable();
    const shares = () =>
      [...el.querySelectorAll<HTMLInputElement>('[aria-label$="close share in percent"]')].map(
        (i) => Number(i.value),
      );
    expect(shares()).toEqual([50, 50]);
    expect(el.querySelectorAll('tbody tr').length).toBeGreaterThanOrEqual(2);
    q<HTMLButtonElement>(el, '[aria-label="Remove target 2"]').click();
    await fixture.whenStable();
    expect(shares()).toEqual([100]);
    expect(el.querySelector('[data-testid="rule-errors"]')).toBeNull();
  });

  it('saves a plan, persists it and can undo a delete', async () => {
    button(el, 'Save plan').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="plans"] li')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(PLANS_KEY)!)).toHaveLength(1);

    q<HTMLButtonElement>(el, '[aria-label="Delete plan BTC"]').click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="plans"]')).toBeNull();
    button(el, 'Undo').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="plans"] li')).toHaveLength(1);
  });

  it('autosaves the draft', async () => {
    type(q(el, '#balance'), '2500');
    await fixture.whenStable();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!).input.balance).toBe(2500);
  });

  it('fills the entry from the live price API and shows API errors', async () => {
    button(el, 'Live price').click();
    http
      .expectOne((r) => r.params.get('symbol') === 'BTCUSDT')
      .flush({ symbol: 'BTCUSDT', price: '100.5' });
    await fixture.whenStable();
    expect(q<HTMLInputElement>(el, '#entry').value).toBe('100.5');

    type(q(el, '#symbol'), 'zzz');
    button(el, 'Live price').click();
    http.expectOne(() => true).flush({}, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(text('[data-testid="price-error"]')).toBe('ZZZUSDT is not a known pair.');
  });
});
