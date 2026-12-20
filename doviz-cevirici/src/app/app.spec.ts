import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { API } from './rates.service';
import { KEYS } from './storage';
import { startDate, todayIso } from './lib/series';

const LATEST = {
  amount: 1,
  base: 'EUR',
  date: '2026-12-11',
  rates: { USD: 1.25, GBP: 0.8, TRY: 40, JPY: 160, CHF: 0.95 },
};

function series(from: string, to: string) {
  const day = (d: string, usd: number) => ({ [d]: { USD: usd, TRY: 40, GBP: 0.8 } });
  void from;
  void to;
  return {
    base: 'EUR',
    start_date: '2026-11-13',
    end_date: '2026-12-11',
    rates: { ...day('2026-12-09', 1.25), ...day('2026-12-10', 1.0), ...day('2026-12-11', 1.25) },
  };
}

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let http: HttpTestingController;

  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const has = (sel: string) => el.querySelector(sel) !== null;
  const text = (sel: string) => q(sel).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string): HTMLButtonElement => {
    const b = [...el.querySelectorAll('button')].find(
      (x) =>
        x.textContent?.replace(/\s+/g, ' ').trim() === label ||
        x.getAttribute('aria-label') === label,
    );
    if (!b) throw new Error(`no button ${label}`);
    return b;
  };
  /** Runs change detection and lets resource/microtask work settle (requests may be pending). */
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      TestBed.tick();
      await new Promise((r) => setTimeout(r));
    }
  };
  const latestReq = (): TestRequest => http.expectOne(`${API}/latest`);
  const historyReqs = () => http.match((r) => r.url.endsWith('..'));
  const flushHistory = () => historyReqs().forEach((r) => r.flush(series('', '')));
  const type = async (sel: string, value: string) => {
    const input = q<HTMLInputElement>(sel);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const select = async (sel: string, value: string) => {
    const s = q<HTMLSelectElement>(sel);
    s.value = value;
    s.dispatchEvent(new Event('change'));
    await settle();
  };

  async function create(online = true) {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    await settle();
    if (online) {
      latestReq().flush(LATEST);
      await settle();
      flushHistory();
      await settle();
    }
  }

  beforeEach(async () => {
    localStorage.clear();
    history.replaceState(null, '', location.pathname);
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => http.verify());

  it('converts the default 100 USD to EUR with both rate directions and the ECB date', async () => {
    await create();
    expect(text('h1')).toBe('Exchange Desk');
    expect(text('[data-testid="result"]')).toBe('€80.00');
    expect(text('[data-testid="rate-line"]')).toBe('1 USD = 0.8000 EUR · 1 EUR = 1.2500 USD');
    expect(text('[data-testid="as-of"]')).toContain('11 Dec 2026');
    expect(location.hash).toBe('#/USD/EUR/100');
  });

  it('recalculates as you type and explains invalid input', async () => {
    await create();
    await type('#amount', '1.234,50');
    expect(text('[data-testid="result"]')).toBe('€987.60');
    await type('#amount', '-3');
    expect(text('[role="alert"]')).toBe('Amount must be positive');
    expect(q('#amount').getAttribute('aria-invalid')).toBe('true');
    expect(has('[data-testid="result"]')).toBe(false);
  });

  it('changes currencies, swaps them and fetches the new history', async () => {
    await create();
    await select('#to', 'TRY');
    flushHistory();
    await settle();
    expect(text('[data-testid="result"]')).toBe('₺3,200.00');
    button('Swap currencies').click();
    await settle();
    const [req] = historyReqs();
    expect(req.request.params.get('symbols')).toBe('TRY,USD');
    req.flush(series('', ''));
    await settle();
    expect(text('[data-testid="rate-line"]')).toContain('1 TRY = 0.0313 USD');
    expect(location.hash).toBe('#/TRY/USD/100');
  });

  it('saves a pair, loads it from the list and removes it', async () => {
    localStorage.setItem(KEYS.favorites, '[]');
    await create();
    expect(has('[data-testid="fav-empty"]')).toBe(true);
    await select('#to', 'GBP');
    flushHistory();
    q<HTMLButtonElement>('[data-testid="favorite"]').click();
    await settle();
    expect(q('[data-testid="favorite"]').getAttribute('aria-pressed')).toBe('true');
    expect(text('[data-testid="favorites"]')).toContain('USD → GBP0.6400');
    expect(JSON.parse(localStorage.getItem(KEYS.favorites)!)).toEqual([{ from: 'USD', to: 'GBP' }]);

    await select('#to', 'JPY');
    flushHistory();
    [...el.querySelectorAll<HTMLButtonElement>('[data-testid="favorites"] button')][0].click();
    await settle();
    flushHistory();
    expect(q<HTMLSelectElement>('#to').value).toBe('GBP');

    button('Remove USD to GBP').click();
    await settle();
    expect(has('[data-testid="fav-empty"]')).toBe(true);
  });

  it('uses saved rates offline and says so', async () => {
    localStorage.setItem(
      KEYS.rates,
      JSON.stringify({ base: 'EUR', date: '2026-12-01', rates: { USD: 2 }, savedAt: 1 }),
    );
    await create(false);
    latestReq().error(new ProgressEvent('error'));
    await settle();
    flushHistory();
    await settle();
    expect(text('[data-testid="stale"]')).toContain('saved rates from 1 Dec 2026');
    expect(text('[data-testid="result"]')).toBe('€50.00');
  });

  it('shows an error with retry when there are no rates at all', async () => {
    await create(false);
    latestReq().error(new ProgressEvent('error'));
    await settle();
    flushHistory();
    await settle();
    expect(text('[data-testid="latest-error"]')).toContain('Could not reach the rates service');
    button('Retry').click();
    await settle();
    latestReq().flush(LATEST);
    await settle();
    expect(text('[data-testid="result"]')).toBe('€80.00');
  });

  it('draws the history with stats, switches range and reads points by keyboard', async () => {
    await create();
    expect(has('[data-testid="chart-line"]')).toBe(true);
    expect(text('[data-testid="change"]')).toBe('+0.00%');
    expect(text('[data-testid="stats"]')).toMatch(/High\s*1\.0000 10 Dec/);
    expect(q('[data-testid="chart"]').getAttribute('aria-label')).toContain('over 3 days');

    q('[data-testid="chart"]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await settle();
    expect(text('[data-testid="tooltip"]')).toBe('0.8000 · 9 Dec 2026');
    q('[data-testid="chart"]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    await settle();
    expect(text('[data-testid="tooltip"]')).toBe('1.0000 · 10 Dec 2026');

    button('1Y').click();
    await settle();
    const [req] = historyReqs();
    expect(req.request.url).toMatch(new RegExp(`/${startDate(todayIso(), 365)}\\.\\.$`));
    req.flush('down', { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(text('[data-testid="chart-error"]')).toContain('error (503)');
    expect(localStorage.getItem(KEYS.range)).toBe('1Y');
  });

  it('explains the chart when both currencies are the same', async () => {
    await create();
    await select('#to', 'USD');
    expect(has('[data-testid="chart-same"]')).toBe(true);
    expect(text('[data-testid="result"]')).toBe('$100.00');
  });

  it('opens a shared link and supports keyboard shortcuts', async () => {
    history.replaceState(null, '', '#/gbp/try/50');
    await create();
    expect(text('[data-testid="result"]')).toBe('₺2,500.00');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    await settle();
    flushHistory();
    expect(location.hash).toBe('#/TRY/GBP/50');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    await settle();
    expect(q('[data-testid="favorite"]').getAttribute('aria-pressed')).toBe('true');
    // Typing in the amount field must not trigger shortcuts.
    q('#amount').dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    await settle();
    expect(location.hash).toBe('#/TRY/GBP/50');
  });

  it('lists the amount in popular currencies and picks one on click', async () => {
    await create();
    expect(text('[data-testid="quick"]')).toContain('TRYTurkish Lira₺3,200.00');
    button('Convert to Swiss Franc').click();
    await settle();
    flushHistory();
    expect(q<HTMLSelectElement>('#to').value).toBe('CHF');
  });

  it('toggles and remembers dark mode', async () => {
    await create();
    button('Dark mode').click();
    await settle();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
