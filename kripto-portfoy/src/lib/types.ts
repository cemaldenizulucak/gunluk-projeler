export const CURRENCIES = ['usd', 'eur', 'try', 'gbp'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** One coin the user owns. The buy price is stored in the currency it was entered in. */
export interface Holding {
  coinId: string; // CoinGecko id, e.g. "bitcoin"
  symbol: string;
  name: string;
  image?: string;
  amount: number;
  buyPrice: number; // average cost per coin
  buyCurrency: Currency;
}

/** The subset of a CoinGecko /coins/markets row that the app uses. */
export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  sparkline_in_7d?: { price: number[] };
}

export interface SearchCoin {
  id: string;
  name: string;
  symbol: string;
  thumb: string;
  market_cap_rank: number | null;
}

/** Value of 1 BTC in each currency (CoinGecko /exchange_rates); used to convert between fiat currencies. */
export type Rates = Partial<Record<Currency, number>>;

export interface HoldingRow {
  holding: Holding;
  image?: string;
  price: number | null;
  value: number | null;
  cost: number | null;
  pnl: number | null;
  pnlPct: number | null;
  change24h: number | null;
  share: number; // 0..1 of total value
  sparkline: number[];
}

export interface Totals {
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number | null;
  change24h: number; // money change over the last 24h
  change24hPct: number | null;
  pricedCount: number;
}
