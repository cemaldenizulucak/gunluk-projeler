import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError, timeout } from 'rxjs';

/** Binance public market-data mirror: free, no API key, CORS enabled. */
export const PRICE_API = 'https://data-api.binance.vision/api/v3/ticker/price';

const QUOTES = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH', 'TRY', 'EUR'];

/** "btc" → "BTCUSDT", "eth/usdc" → "ETHUSDC". Returns '' for empty input. */
export function normalizeSymbol(symbol: string): string {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!s) return '';
  return QUOTES.some((q) => s.length > q.length && s.endsWith(q)) ? s : `${s}USDT`;
}

/** Fetches the last traded price of a spot pair. Errors are turned into readable messages. */
@Injectable({ providedIn: 'root' })
export class PriceService {
  private readonly http = inject(HttpClient);

  lastPrice(symbol: string): Observable<number> {
    const pair = normalizeSymbol(symbol);
    if (!pair) return throwError(() => new Error('Type a symbol first, e.g. BTC or ETHUSDT.'));
    return this.http
      .get<{ symbol: string; price: string }>(PRICE_API, { params: { symbol: pair } })
      .pipe(
        timeout(8000),
        map((r) => {
          const price = Number(r.price);
          if (!(price > 0)) throw new Error(`No price for ${pair}.`);
          return price;
        }),
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse) {
            const msg =
              err.status === 400
                ? `${pair} is not a known pair.`
                : 'Price service is not reachable. Check your connection.';
            return throwError(() => new Error(msg));
          }
          if (err instanceof Error && err.name === 'TimeoutError')
            return throwError(() => new Error('Price service timed out.'));
          return throwError(() =>
            err instanceof Error ? err : new Error('Could not load the price.'),
          );
        }),
      );
  }
}
