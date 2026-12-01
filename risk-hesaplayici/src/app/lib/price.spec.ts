import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PRICE_API, PriceService, normalizeSymbol } from './price';

describe('normalizeSymbol', () => {
  it('adds USDT when no quote currency is given', () => {
    expect(normalizeSymbol('btc')).toBe('BTCUSDT');
    expect(normalizeSymbol(' eth/usdc ')).toBe('ETHUSDC');
    expect(normalizeSymbol('SOLUSDT')).toBe('SOLUSDT');
    expect(normalizeSymbol('USDT')).toBe('USDTUSDT');
    expect(normalizeSymbol('  ')).toBe('');
  });
});

describe('PriceService', () => {
  let service: PriceService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PriceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('returns the last price as a number', () => {
    let price = 0;
    service.lastPrice('btc').subscribe((p) => (price = p));
    const req = http.expectOne((r) => r.url === PRICE_API && r.params.get('symbol') === 'BTCUSDT');
    req.flush({ symbol: 'BTCUSDT', price: '65000.50' });
    expect(price).toBe(65000.5);
  });

  it('explains an unknown pair', () => {
    let message = '';
    service.lastPrice('nope').subscribe({ error: (e: Error) => (message = e.message) });
    http.expectOne(() => true).flush({ code: -1121 }, { status: 400, statusText: 'Bad Request' });
    expect(message).toBe('NOPEUSDT is not a known pair.');
  });

  it('explains a network failure', () => {
    let message = '';
    service.lastPrice('btc').subscribe({ error: (e: Error) => (message = e.message) });
    http.expectOne(() => true).error(new ProgressEvent('error'));
    expect(message).toContain('not reachable');
  });

  it('does not call the API for an empty symbol', () => {
    let message = '';
    service.lastPrice('').subscribe({ error: (e: Error) => (message = e.message) });
    expect(message).toContain('Type a symbol');
  });
});
