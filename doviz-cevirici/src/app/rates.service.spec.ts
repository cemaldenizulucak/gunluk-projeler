import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API, RatesService } from './rates.service';
import { KEYS } from './storage';

describe('RatesService', () => {
  let api: RatesService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RatesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads latest rates and saves them for offline use', async () => {
    const p = firstValueFrom(api.latest());
    http
      .expectOne(`${API}/latest`)
      .flush({ amount: 1, base: 'EUR', date: '2026-12-11', rates: { USD: 1.08 } });
    const r = await p;
    expect(r).toMatchObject({ base: 'EUR', date: '2026-12-11', stale: false });
    expect(JSON.parse(localStorage.getItem(KEYS.rates)!).rates.USD).toBe(1.08);
  });

  it('falls back to saved rates when offline, marked as stale', async () => {
    localStorage.setItem(
      KEYS.rates,
      JSON.stringify({ base: 'EUR', date: '2026-12-01', rates: { USD: 1.05 }, savedAt: 1 }),
    );
    const p = firstValueFrom(api.latest());
    http.expectOne(`${API}/latest`).error(new ProgressEvent('error'));
    expect(await p).toMatchObject({ date: '2026-12-01', stale: true, savedAt: 1 });
  });

  it('gives a readable error with nothing saved, and rejects malformed bodies', async () => {
    const p = firstValueFrom(api.latest());
    http.expectOne(`${API}/latest`).error(new ProgressEvent('error'));
    await expect(p).rejects.toThrow('Could not reach the rates service');

    const q = firstValueFrom(api.latest());
    http.expectOne(`${API}/latest`).flush({ base: 'EUR', date: 'x', rates: { USD: 'oops' } });
    await expect(q).rejects.toThrow('unexpected answer');
  });

  it('requests only the non-EUR legs for history and caches the result', async () => {
    const p = firstValueFrom(api.history('USD', 'EUR', '2026-11-13'));
    const req = http.expectOne((r) => r.url === `${API}/2026-11-13..`);
    expect(req.request.params.get('symbols')).toBe('USD');
    req.flush({
      base: 'EUR',
      start_date: '2026-11-13',
      end_date: '2026-11-14',
      rates: { '2026-11-13': { USD: 1.25 } },
    });
    expect(await p).toEqual([{ date: '2026-11-13', rate: 0.8 }]);

    expect(await firstValueFrom(api.history('USD', 'EUR', '2026-11-13'))).toHaveLength(1);
    expect(await firstValueFrom(api.history('TRY', 'TRY', '2026-11-13'))).toEqual([]);
  });

  it('maps HTTP errors for history', async () => {
    const p = firstValueFrom(api.history('USD', 'XXX', '2026-11-13'));
    http
      .expectOne((r) => r.url.startsWith(`${API}/`))
      .flush('nope', { status: 404, statusText: 'Not Found' });
    await expect(p).rejects.toThrow('not available for this currency');
  });
});
