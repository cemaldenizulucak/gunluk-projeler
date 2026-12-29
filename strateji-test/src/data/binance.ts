import type { Candles } from '../engine/types';
import { fromRows, rowProblem } from './candles';
import { MIN_BARS } from './csv';

/** Binance's public market data address: free, no key, allows requests from other sites. */
const API = 'https://data-api.binance.vision/api/v3/klines';
const PAGE = 1000;

export const SYMBOLS = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK'];
export const INTERVALS = { '1h': '1 hour', '4h': '4 hours', '1d': '1 day', '1w': '1 week' };
export const COUNTS = [1000, 3000, 5000];

export interface Market { symbol: string; interval: keyof typeof INTERVALS; bars: number }

/** Loads the newest closed bars. The API gives 1,000 at a time, so older pages follow until there are enough. */
export async function loadMarket({ symbol, interval, bars }: Market, signal: AbortSignal, now = Date.now()): Promise<Candles> {
  let rows: number[][] = [];
  let end: number | null = null;
  while (rows.length < bars) {
    const query = new URLSearchParams({ symbol: `${symbol}USDT`, interval, limit: String(PAGE) });
    if (end !== null) query.set('endTime', String(end));
    let response: Response;
    try {
      response = await fetch(`${API}?${query}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new Error('The price service can’t be reached. Check your connection, or use the sample or a CSV file.');
    }
    if (response.status === 429 || response.status === 418) throw new Error('Too many requests to the price service. Wait a minute and try again.');
    if (!response.ok) throw new Error(`The price service answered with error ${response.status}. Try again later.`);
    const data: unknown = await response.json().catch(() => null);
    if (!Array.isArray(data)) throw new Error('The price service sent an answer this app can’t read.');
    // Column 6 is the close time. The bar that is still forming is left out: its prices will change.
    const page = data.filter((r: unknown[]) => Number(r[6]) < now).map((r: unknown[]) => r.slice(0, 6).map(Number));
    if (page.some((row) => rowProblem(row))) throw new Error('The price service sent prices this app can’t read.');
    rows = [...page, ...rows];
    if (data.length < PAGE) break;
    end = Number(data[0][0]) - 1;
  }
  if (rows.length < MIN_BARS) throw new Error(`Only ${rows.length} bars exist for this choice. Pick a shorter bar length.`);
  return fromRows(rows.slice(-bars));
}
