/** Deterministic sample data so the dashboard looks real and tests stay stable. */

export const REGIONS = ['Europe', 'North America', 'Asia Pacific', 'Latin America', 'Middle East'] as const;
export const CHANNELS = ['Organic', 'Paid search', 'Social', 'Email', 'Referral'] as const;
export const PRODUCTS = ['Starter plan', 'Team plan', 'Business plan', 'Add-on seats', 'Support pack'] as const;
export const STATUSES = ['paid', 'pending', 'refunded'] as const;

export type Region = (typeof REGIONS)[number];
export type Channel = (typeof CHANNELS)[number];
export type Product = (typeof PRODUCTS)[number];
export type Status = (typeof STATUSES)[number];

export interface Order {
  id: string;
  date: string; // YYYY-MM-DD
  customer: string;
  region: Region;
  channel: Channel;
  product: Product;
  amount: number; // USD, 2 decimals
  status: Status;
}

/** Last day included in the generated data set. */
export const DATA_END = '2026-11-30';

const PRICE: Record<Product, number> = {
  'Starter plan': 29,
  'Team plan': 99,
  'Business plan': 299,
  'Add-on seats': 45,
  'Support pack': 149,
};

const FIRST = ['Nova', 'Atlas', 'Blue', 'Cedar', 'Delta', 'Echo', 'Fjord', 'Granite', 'Harbor', 'Iris', 'Juniper', 'Kite', 'Lumen', 'Maple', 'North', 'Orbit'];
const LAST = ['Labs', 'Studio', 'Systems', 'Works', 'Group', 'Digital', 'Partners', 'Co'];

/** mulberry32: tiny seeded PRNG. Same seed → same sequence. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, items: readonly T[], weights?: readonly number[]): T {
  if (!weights) return items[Math.floor(r() * items.length)];
  const total = weights.reduce((s, w) => s + w, 0);
  let x = r() * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i];
    if (x < 0) return items[i];
  }
  return items[items.length - 1];
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates `days` days of orders ending on `end`. Volume grows slowly over time
 * and has a weekly rhythm (fewer orders at weekends), like a real SaaS store.
 */
export function generateOrders(days = 730, end = DATA_END, seed = 42): Order[] {
  const r = rng(seed);
  const orders: Order[] = [];
  let n = 1;
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
    const growth = 1 + (days - i) / days; // volume doubles across the data set
    const base = weekday === 0 || weekday === 6 ? 4 : 7;
    const count = Math.round(base * growth * (0.7 + r() * 0.6));
    for (let k = 0; k < count; k++) {
      const product = pick(r, PRODUCTS, [5, 4, 2, 3, 1]);
      const qty = product === 'Add-on seats' ? 1 + Math.floor(r() * 5) : 1;
      const amount = Math.round(PRICE[product] * qty * (0.9 + r() * 0.2) * 100) / 100;
      orders.push({
        id: 'ORD-' + String(n++).padStart(5, '0'),
        date,
        customer: `${pick(r, FIRST)} ${pick(r, LAST)}`,
        region: pick(r, REGIONS, [5, 6, 3, 2, 1]),
        channel: pick(r, CHANNELS, [5, 4, 3, 2, 1]),
        product,
        amount,
        status: pick(r, STATUSES, [88, 7, 5]),
      });
    }
  }
  return orders;
}
