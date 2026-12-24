import type { Database, SqlValue } from 'sql.js';
import { insertRows } from './insert';
import { createRandom, isoDay } from './random';

const FIRST = 'Ada Aylin Bora Carla Deniz Elif Emre Felix Greta Hana Ivo Jonas Kerem Lena Leyla Mara Mert Nils Nora Omar Pia Rafael Selin Sofia Tara Theo Umut Vera Yann Zeynep'.split(' ');
const LAST = 'Acar Berg Castro Demir Engel Fischer Garcia Hansen Ilic Jensen Kaya Lindt Moreau Novak Okafor Polat Rossi Silva Tanaka Usta Vidal Weber Yildiz Zeman'.split(' ');
const CITIES = ['Istanbul', 'Berlin', 'Lisbon', 'Oslo', 'Vienna', 'Izmir', 'Ghent', 'Turin'];
const CITY_WEIGHTS = [9, 7, 4, 3, 3, 4, 2, 2];

// name, origin, roast, price per bag, stock in kg, popularity
const COFFEES: [string, string, string, number, number, number][] = [
  ['Morning Ferry', 'Ethiopia', 'light', 14.5, 42, 10],
  ['Slow Lane', 'Colombia', 'medium', 12, 88, 14],
  ['Copper Roof', 'Brazil', 'dark', 10.5, 120, 16],
  ['Night Tram', 'Indonesia', 'dark', 11.5, 64, 9],
  ['Paper Lantern', 'Kenya', 'light', 16, 18, 6],
  ['Harbour Fog', 'Guatemala', 'medium', 13, 51, 8],
  ['Red Umbrella', 'Rwanda', 'light', 15, 23, 5],
  ['Window Seat', 'Costa Rica', 'medium', 13.5, 37, 7],
  ['Two Bridges', 'Ethiopia', 'medium', 14, 45, 6],
  ['Old Typewriter', 'Peru', 'medium', 12.5, 58, 4],
  ['Late Checkout', 'Colombia', 'dark', 11, 73, 7],
  ['Quiet Decaf', 'Mexico', 'medium', 13, 30, 3],
  ['Gravel Road', 'Uganda', 'dark', 9.5, 95, 3],
  ['Winter Batch 09', 'Panama', 'light', 28, 4, 0],
];

const SCHEMA = `
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  joined_on TEXT NOT NULL,
  newsletter INTEGER NOT NULL CHECK (newsletter IN (0, 1))
);
CREATE TABLE coffees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT NOT NULL,
  roast TEXT NOT NULL CHECK (roast IN ('light', 'medium', 'dark')),
  price REAL NOT NULL,
  stock_kg REAL NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  ordered_on TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('delivered', 'shipped', 'cancelled'))
);
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  coffee_id INTEGER NOT NULL REFERENCES coffees (id),
  bags INTEGER NOT NULL CHECK (bags > 0),
  unit_price REAL NOT NULL,
  PRIMARY KEY (order_id, coffee_id)
);
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  coffee_id INTEGER NOT NULL REFERENCES coffees (id),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT
);
CREATE VIEW order_totals AS
  SELECT o.id AS order_id, o.customer_id, o.ordered_on, o.status, round(sum(i.bags * i.unit_price), 2) AS total
  FROM orders o JOIN order_items i ON i.order_id = o.id
  GROUP BY o.id;
`;

const COMMENTS = ['Great with milk', 'Bright and fruity', 'A bit too bitter for me', 'My new everyday coffee', 'Smells wonderful', 'Arrived fresh', 'Nice, but pricey', 'Smooth finish'];

export function buildCoffee(db: Database): void {
  const random = createRandom(2025);
  const customers: SqlValue[][] = [];
  const names = new Set<string>();
  while (customers.length < 240) {
    const name = `${random.pick(FIRST)} ${random.pick(LAST)}`;
    if (names.has(name)) continue;
    names.add(name);
    const joined = Math.floor((customers.length / 240) * 640);
    customers.push([customers.length + 1, name, CITIES[random.weighted(CITY_WEIGHTS)]!, isoDay('2024-01-08', joined), random.next() < 0.6 ? 1 : 0]);
  }

  // Some customers signed up and never ordered; a few order all the time.
  const appetite = customers.map(() => (random.next() < 0.12 ? 0 : 0.3 + random.next() ** 4 * 6));
  const popularity = COFFEES.map((coffee) => coffee[5]);
  const orders: SqlValue[][] = [];
  const items: SqlValue[][] = [];
  for (let day = 0; day < 365; day++) {
    const date = isoDay('2025-01-01', day);
    const month = Number(date.slice(5, 7));
    const season = month >= 11 ? 1.6 : month >= 6 && month <= 8 ? 0.7 : 1;
    const count = Math.round((3 + (day / 365) * 3 + random.next() * 3) * season);
    const weights = appetite.map((a, i) => (String(customers[i]![3]) <= date ? a : 0));
    for (let n = 0; n < count; n++) {
      const id = orders.length + 1;
      const roll = random.next();
      const status = roll < 0.05 ? 'cancelled' : day > 358 ? 'shipped' : 'delivered';
      orders.push([id, customers[random.weighted(weights)]![0]!, date, status]);
      const chosen = new Set<number>();
      const lines = 1 + random.weighted([5, 3, 2]);
      while (chosen.size < lines) chosen.add(random.weighted(popularity));
      for (const index of chosen) {
        const price = COFFEES[index]![3];
        // Prices went up by 50 cents in July: the order keeps the price that was paid.
        items.push([id, index + 1, 1 + random.weighted([6, 3, 1, 1]), month < 7 ? price - 0.5 : price]);
      }
    }
  }

  const bought = new Map<string, [number, number]>();
  items.forEach((item) => {
    const customer = Number(orders[Number(item[0]) - 1]![1]);
    bought.set(`${customer}:${item[1]}`, [customer, Number(item[1])]);
  });
  const reviews: SqlValue[][] = [];
  for (const [customer, coffee] of bought.values()) {
    if (random.next() > 0.3) continue;
    const stars = 1 + random.weighted(coffee % 4 === 1 ? [0, 1, 2, 6, 9] : [1, 2, 5, 7, 4]);
    reviews.push([reviews.length + 1, customer, coffee, stars, random.next() < 0.45 ? random.pick(COMMENTS) : null]);
  }

  db.exec('BEGIN');
  db.exec(SCHEMA);
  insertRows(db, 'customers', customers);
  insertRows(db, 'coffees', COFFEES.map((coffee, i) => [i + 1, ...coffee.slice(0, 5)]));
  insertRows(db, 'orders', orders);
  insertRows(db, 'order_items', items);
  insertRows(db, 'reviews', reviews);
  db.exec('COMMIT');
}
