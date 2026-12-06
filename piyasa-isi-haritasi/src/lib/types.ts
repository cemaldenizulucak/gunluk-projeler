/** One row of CoinGecko's /coins/markets response (only the fields the app uses). */
export interface Coin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
}

export type Currency = 'usd' | 'eur' | 'try';
export type SizeMetric = 'volume' | 'marketCap';
export type Period = '1h' | '24h' | '7d';

export interface Settings {
  currency: Currency;
  metric: SizeMetric;
  period: Period;
  limit: 25 | 50 | 100;
  hideStable: boolean;
  theme: 'light' | 'dark' | null;
}

export interface Tile {
  coin: Coin;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Snapshot {
  currency: Currency;
  savedAt: number;
  coins: Coin[];
}
