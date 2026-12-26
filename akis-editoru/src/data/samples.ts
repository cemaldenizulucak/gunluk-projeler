import type { Cell, Table } from '../engine/values';

/** Same seed, same data: every visitor sees the same numbers. (mulberry32) */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRODUCTS: [name: string, category: string, price: number, cost: number, weight: number][] = [
  ['Sourdough', 'bread', 6.5, 2.1, 9],
  ['Rye loaf', 'bread', 5.8, 2.4, 5],
  ['Baguette', 'bread', 2.9, 0.8, 10],
  ['Croissant', 'pastry', 3.2, 1.5, 12],
  ['Cinnamon bun', 'pastry', 3.8, 1.3, 9],
  ['Apple tart', 'cake', 24, 13.5, 2],
  ['Carrot cake', 'cake', 28, 12, 2],
  ['Filter coffee', 'drink', 2.6, 0.35, 14],
  ['Hot chocolate', 'drink', 3.9, 1.1, 5],
];
const SHOPS = ['Harbour', 'Station', 'Old Town'];
const DAYS = 91;

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const dateAt = (day: number) => new Date(Date.UTC(2026, 2, 1 + day)).toISOString().slice(0, 10);

function weatherRows(): Cell[][] {
  const random = seededRandom(41);
  return Array.from({ length: DAYS }, (_, day) => {
    const wet = random() < 0.36;
    const temperature = round(6 + (day / DAYS) * 13 + (random() - 0.5) * 6 - (wet ? 2 : 0), 1);
    return [dateAt(day), temperature, wet ? round(1 + random() * 14, 1) : 0];
  });
}

function saleRows(weather: Cell[][]): Cell[][] {
  const random = seededRandom(7);
  const totalWeight = PRODUCTS.reduce((sum, product) => sum + product[4], 0);
  const rows: Cell[][] = [];
  weather.forEach(([date = null, , rain], day) => {
    const weekend = [0, 6].includes(new Date(Date.UTC(2026, 2, 1 + day)).getUTCDay());
    const orders = Math.round((weekend ? 17 : 11) * (Number(rain) > 0 ? 0.72 : 1) * (0.85 + random() * 0.3));
    for (let i = 0; i < orders; i++) {
      let pick = random() * totalWeight;
      const product = PRODUCTS.find((candidate) => (pick -= candidate[4]) < 0) ?? PRODUCTS[0]!;
      const shop = SHOPS[Math.floor(random() ** 1.3 * SHOPS.length)] ?? 'Harbour';
      rows.push([rows.length + 1001, date, shop, product[0], 1 + Math.floor(random() ** 2 * (product[1] === 'cake' ? 2 : 6))]);
    }
  });
  return rows;
}

const weather = weatherRows();

export const SAMPLES: Record<string, { label: string; table: Table }> = {
  sales: { label: 'Bakery sales', table: { columns: ['order', 'date', 'shop', 'product', 'qty'], rows: saleRows(weather) } },
  products: { label: 'Bakery products', table: { columns: ['product', 'category', 'price', 'cost'], rows: PRODUCTS.map((product) => product.slice(0, 4)) } },
  weather: { label: 'Daily weather', table: { columns: ['date', 'temperature', 'rain'], rows: weather } },
};
