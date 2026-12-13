import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, TimeoutError, catchError, map, of, tap, throwError, timeout } from 'rxjs';
import { RateTable } from './lib/money';
import { Point, SeriesResponse, toPoints } from './lib/series';
import { KEYS, read, write } from './storage';

export const API = 'https://api.frankfurter.dev/v1';
const TIMEOUT_MS = 12_000;

export interface LatestRates extends RateTable {
  /** true when the network failed and these are the last saved rates. */
  stale: boolean;
  savedAt: number;
}

function isRateTable(x: unknown): x is RateTable {
  if (typeof x !== 'object' || x === null) return false;
  const t = x as Record<string, unknown>;
  return (
    typeof t['base'] === 'string' &&
    typeof t['date'] === 'string' &&
    typeof t['rates'] === 'object' &&
    t['rates'] !== null &&
    Object.values(t['rates'] as object).every((v) => typeof v === 'number' && v > 0)
  );
}

function isSeries(x: unknown): x is SeriesResponse {
  if (typeof x !== 'object' || x === null) return false;
  const t = x as Record<string, unknown>;
  return typeof t['base'] === 'string' && typeof t['rates'] === 'object' && t['rates'] !== null;
}

/** Turns transport errors into one sentence a user can act on. */
export function friendlyError(err: unknown): Error {
  if (err instanceof TimeoutError) return new Error('The rates service took too long to answer.');
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0)
      return new Error('Could not reach the rates service. Check your connection.');
    if (err.status === 404 || err.status === 422)
      return new Error('Rates are not available for this currency.');
    if (err.status === 429) return new Error('Too many requests. Please wait a moment and retry.');
    return new Error(`The rates service returned an error (${err.status}).`);
  }
  return err instanceof Error ? err : new Error('Something went wrong while loading rates.');
}

export function readCachedRates(): LatestRates | null {
  const raw = read(KEYS.rates);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRateTable(data)) return null;
    const savedAt = (data as { savedAt?: unknown }).savedAt;
    return {
      base: data.base,
      date: data.date,
      rates: data.rates,
      stale: true,
      savedAt: typeof savedAt === 'number' ? savedAt : 0,
    };
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class RatesService {
  private readonly http = inject(HttpClient);
  private readonly seriesCache = new Map<string, Point[]>();

  /**
   * One request (base EUR) gives every cross rate. Saved after each success,
   * so the converter still works offline with a clear "saved rates" notice.
   */
  latest(): Observable<LatestRates> {
    return this.http.get<unknown>(`${API}/latest`).pipe(
      timeout(TIMEOUT_MS),
      map((body) => {
        if (!isRateTable(body)) throw new Error('The rates service sent an unexpected answer.');
        return {
          base: body.base,
          date: body.date,
          rates: body.rates,
          stale: false,
          savedAt: Date.now(),
        };
      }),
      tap((fresh) =>
        write(
          KEYS.rates,
          JSON.stringify({
            base: fresh.base,
            date: fresh.date,
            rates: fresh.rates,
            savedAt: fresh.savedAt,
          }),
        ),
      ),
      catchError((err: unknown) => {
        const cached = readCachedRates();
        return cached ? of(cached) : throwError(() => friendlyError(err));
      }),
    );
  }

  /** Daily cross rates for a pair since `start` (open-ended range), cached per pair and start date. */
  history(from: string, to: string, start: string): Observable<Point[]> {
    if (from === to) return of([]);
    const key = `${from}/${to}@${start}`;
    const hit = this.seriesCache.get(key);
    if (hit) return of(hit);
    const symbols = [from, to].filter((c) => c !== 'EUR').join(',');
    return this.http.get<unknown>(`${API}/${start}..`, { params: { symbols } }).pipe(
      timeout(TIMEOUT_MS),
      map((body) => {
        if (!isSeries(body)) throw new Error('The rates service sent an unexpected answer.');
        return toPoints(body, from, to);
      }),
      tap((points) => this.seriesCache.set(key, points)),
      catchError((err: unknown) => throwError(() => friendlyError(err))),
    );
  }
}
