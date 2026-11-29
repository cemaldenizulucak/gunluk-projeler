import { vi } from 'vitest';
import type { MarketCoin } from '../lib/types';

const spark = (from: number, to: number, n = 169) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));

export const MARKETS: Record<string, MarketCoin> = {
  bitcoin: { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: 'https://img.test/btc.png', current_price: 100000, price_change_percentage_24h: 2, sparkline_in_7d: { price: spark(90000, 100000) } },
  ethereum: { id: 'ethereum', symbol: 'eth', name: 'Ethereum', image: 'https://img.test/eth.png', current_price: 4000, price_change_percentage_24h: -1, sparkline_in_7d: { price: spark(4200, 4000) } },
  solana: { id: 'solana', symbol: 'sol', name: 'Solana', image: 'https://img.test/sol.png', current_price: 200, price_change_percentage_24h: 5, sparkline_in_7d: { price: spark(180, 200) } },
  chainlink: { id: 'chainlink', symbol: 'link', name: 'Chainlink', image: 'https://img.test/link.png', current_price: 20, price_change_percentage_24h: 0, sparkline_in_7d: { price: spark(19, 20) } },
  cardano: { id: 'cardano', symbol: 'ada', name: 'Cardano', image: 'https://img.test/ada.png', current_price: 0.5, price_change_percentage_24h: 1, sparkline_in_7d: { price: spark(0.45, 0.5) } },
};

export const RATES = { rates: { usd: { value: 100000 }, eur: { value: 90000 }, try: { value: 4000000 }, gbp: { value: 80000 } } };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Fake CoinGecko: answers /coins/markets, /search and /exchange_rates from the fixtures above. */
export function mockCoinGecko(opts: { marketsStatus?: number } = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/coins/markets')) {
      if (opts.marketsStatus && opts.marketsStatus !== 200) return json({ error: 'x' }, opts.marketsStatus);
      const cur = url.searchParams.get('vs_currency');
      const factor = cur === 'eur' ? 0.9 : cur === 'try' ? 40 : 1;
      const ids = (url.searchParams.get('ids') ?? '').split(',');
      return json(ids.flatMap((id) => (MARKETS[id] ? [{ ...MARKETS[id], current_price: MARKETS[id].current_price * factor }] : [])));
    }
    if (url.pathname.endsWith('/search')) {
      const q = url.searchParams.get('query') ?? '';
      const coins = Object.values(MARKETS)
        .filter((m) => m.name.toLowerCase().includes(q) || m.symbol.includes(q))
        .map((m, i) => ({ id: m.id, name: m.name, symbol: m.symbol.toUpperCase(), thumb: m.image, market_cap_rank: i + 1 }));
      return json({ coins });
    }
    if (url.pathname.endsWith('/exchange_rates')) return json(RATES);
    return json({}, 404);
  });
}
