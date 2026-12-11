export const SAMPLE = `{
  "store": "Northwind Coffee",
  "open": true,
  "rating": 4.7,
  "address": { "city": "Izmir", "zip": "35000", "geo": { "lat": 38.4237, "lng": 27.1428 } },
  "tags": ["specialty", "roastery", "wifi"],
  "menu": [
    { "id": 1, "name": "Flat white", "price": 3.5, "sizes": ["S", "M"], "vegan option": true },
    { "id": 2, "name": "Cold brew", "price": 4.2, "sizes": ["M", "L"], "vegan option": true },
    { "id": 3, "name": "Cheesecake", "price": 5, "sizes": [], "vegan option": false }
  ],
  "manager": null
}`;

export const BROKEN_SAMPLE = `{
  // copied from a JS config file
  name: 'Daily projects',
  version: 2,
  features: ['tree view', 'virtual scroll', 'repair',],
  published: True,
}`;

/** Deterministic pseudo-random numbers so the large sample is identical on every load. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Ada', 'Deniz', 'Ece', 'Kaan', 'Lina', 'Mert', 'Nora', 'Omar', 'Selin', 'Theo', 'Yara', 'Zeki'];
const CITIES = ['Ankara', 'Berlin', 'Izmir', 'Lisbon', 'Oslo', 'Osaka', 'Toronto', 'Valencia'];
const PLANS = ['free', 'pro', 'team'];

export function largeSample(count = 10_000): string {
  const rnd = mulberry32(42);
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const users = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `${pick(FIRST)} ${String.fromCharCode(65 + Math.floor(rnd() * 26))}.`,
    city: pick(CITIES),
    plan: pick(PLANS),
    active: rnd() > 0.2,
    score: Math.round(rnd() * 1000) / 10,
    lastLogin: new Date(Date.UTC(2026, 0, 1) + Math.floor(rnd() * 340) * 86_400_000).toISOString().slice(0, 10),
  }));
  return JSON.stringify({ generated: '2026-12-11', count, users }, null, 2);
}
