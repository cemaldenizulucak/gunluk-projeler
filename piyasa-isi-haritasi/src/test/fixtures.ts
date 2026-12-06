import type { Coin } from '../lib/types';

const coin = (rank: number, id: string, symbol: string, name: string, cap: number, vol: number, h1: number, d1: number, w1: number, price = 1): Coin => ({
  id,
  symbol,
  name,
  image: `https://img.test/${symbol}.png`,
  current_price: price,
  market_cap: cap,
  market_cap_rank: rank,
  total_volume: vol,
  price_change_percentage_1h_in_currency: h1,
  price_change_percentage_24h_in_currency: d1,
  price_change_percentage_7d_in_currency: w1,
});

export const COINS: Coin[] = [
  coin(1, 'bitcoin', 'btc', 'Bitcoin', 2_000_000, 50_000, 0.3, 2, 5, 100000),
  coin(2, 'ethereum', 'eth', 'Ethereum', 500_000, 30_000, -0.4, -3, 8, 4000),
  coin(3, 'tether', 'usdt', 'Tether', 150_000, 90_000, 0, 0.01, 0, 1),
  coin(4, 'solana', 'sol', 'Solana', 100_000, 8_000, 1.2, 6.5, -4, 200),
  coin(5, 'dogecoin', 'doge', 'Dogecoin', 30_000, 4_000, -1, -7, -12, 0.2),
  coin(6, 'cardano', 'ada', 'Cardano', 20_000, 1_000, 0.1, 1, 2, 0.6),
];
