import type { SampleId } from '../engine/types';

export interface Challenge {
  id: string;
  db: SampleId;
  level: 1 | 2 | 3;
  title: string;
  task: string;
  hint: string;
  solution: string;
  /** The task asks for a specific order. */
  ordered: boolean;
}

export const CHALLENGES: Challenge[] = [
  {
    id: 'light-roasts', db: 'coffee', level: 1, ordered: true,
    title: 'Light roasts',
    task: 'List the name and price of all light roast coffees, most expensive first.',
    hint: 'WHERE filters rows, ORDER BY … DESC sorts from high to low.',
    solution: `SELECT name, price FROM coffees WHERE roast = 'light' ORDER BY price DESC;`,
  },
  {
    id: 'customers-per-city', db: 'coffee', level: 1, ordered: false,
    title: 'Customers per city',
    task: 'Show each city and its number of customers, but only cities with at least 25 customers.',
    hint: 'WHERE runs before grouping. To filter on a count you need HAVING.',
    solution: `SELECT city, count(*) FROM customers GROUP BY city HAVING count(*) >= 25;`,
  },
  {
    id: 'never-ordered', db: 'coffee', level: 2, ordered: false,
    title: 'Signed up, never ordered',
    task: 'List the names of customers who have never placed an order.',
    hint: 'A LEFT JOIN keeps customers without a match and fills the order columns with NULL. NOT EXISTS works too.',
    solution: `SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL;`,
  },
  {
    id: 'average-stars', db: 'coffee', level: 2, ordered: false,
    title: 'Every coffee and its rating',
    task: 'Show every coffee name with its number of reviews and average stars. Coffees without reviews must appear with 0 and NULL.',
    hint: 'count(*) counts the empty row a LEFT JOIN produces. count(r.id) does not.',
    solution: `SELECT c.name, count(r.id), avg(r.stars) FROM coffees c LEFT JOIN reviews r ON r.coffee_id = c.id GROUP BY c.id;`,
  },
  {
    id: 'above-average', db: 'coffee', level: 2, ordered: false,
    title: 'Bigger than average',
    task: 'Using the order_totals view, show order_id and total of cancelled orders whose total is above the average total of all orders.',
    hint: 'Calculate the average in a subquery: total > (SELECT …).',
    solution: `SELECT order_id, total FROM order_totals WHERE status = 'cancelled' AND total > (SELECT avg(total) FROM order_totals);`,
  },
  {
    id: 'best-seller-per-roast', db: 'coffee', level: 3, ordered: false,
    title: 'Best seller of each roast',
    task: 'For each roast, show the roast, the name of the coffee with the most bags ordered, and that number of bags. Count all orders.',
    hint: 'Sum the bags per coffee in a CTE, then rank inside each roast with row_number() OVER (PARTITION BY …).',
    solution: `WITH sold AS (
  SELECT c.roast, c.name, sum(i.bags) AS bags
  FROM coffees c JOIN order_items i ON i.coffee_id = c.id
  GROUP BY c.id
), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY roast ORDER BY bags DESC) AS place FROM sold
)
SELECT roast, name, bags FROM ranked WHERE place = 1;`,
  },
  {
    id: 'month-over-month', db: 'coffee', level: 3, ordered: true,
    title: 'Month over month',
    task: 'Show each month (YYYY-MM), its number of orders, and the change from the month before (NULL for the first), in date order.',
    hint: 'Count per month first, then read the previous row with lag(…) OVER (ORDER BY month).',
    solution: `WITH monthly AS (
  SELECT substr(ordered_on, 1, 7) AS month, count(*) AS orders FROM orders GROUP BY month
)
SELECT month, orders, orders - lag(orders) OVER (ORDER BY month) AS change FROM monthly ORDER BY month;`,
  },
  {
    id: 'electric-share', db: 'bikes', level: 1, ordered: false,
    title: 'Electric or classic',
    task: 'Show each bike model with its number of trips and average trip length in minutes.',
    hint: 'Join trips to bikes, then group by model.',
    solution: `SELECT b.model, count(*), avg(t.minutes) FROM trips t JOIN bikes b ON b.id = t.bike_id GROUP BY b.model;`,
  },
  {
    id: 'round-trips', db: 'bikes', level: 2, ordered: true,
    title: 'Back where they started',
    task: 'Show the name of each station and its number of round trips (same start and end), most first. Sort equal counts by name.',
    hint: 'A round trip is a row where the two station ids are equal.',
    solution: `SELECT s.name, count(*) AS trips FROM trips t JOIN stations s ON s.id = t.start_station_id
WHERE t.start_station_id = t.end_station_id GROUP BY s.id ORDER BY trips DESC, s.name;`,
  },
  {
    id: 'rush-hour', db: 'bikes', level: 2, ordered: false,
    title: 'Rush hour',
    task: 'For each rider type, show the rider type, the trips started from 07:00 to 09:59, and all trips.',
    hint: 'sum(condition) counts the rows where the condition is true. strftime(\'%H\', …) or substr gives the hour.',
    solution: `SELECT rider, sum(substr(started_at, 12, 2) BETWEEN '07' AND '09'), count(*) FROM trips GROUP BY rider;`,
  },
  {
    id: 'station-balance', db: 'bikes', level: 3, ordered: true,
    title: 'Stations that run empty',
    task: 'Show the five stations that lose the most bikes: name and arrivals minus departures, lowest first. Sort equal values by name.',
    hint: 'Combine departures (as -1) and arrivals (as +1) with UNION ALL, then sum per station.',
    solution: `WITH moves AS (
  SELECT start_station_id AS station_id, -1 AS change FROM trips
  UNION ALL
  SELECT end_station_id, 1 FROM trips
)
SELECT s.name, sum(m.change) AS balance FROM moves m JOIN stations s ON s.id = m.station_id
GROUP BY s.id ORDER BY balance, s.name LIMIT 5;`,
  },
  {
    id: 'weekly-average', db: 'bikes', level: 3, ordered: true,
    title: 'Seven-day average',
    task: 'For each day in January 2025, show the day, its trips, and the average of that day and up to six days before it. Sort by day. Start from January 1.',
    hint: 'A window frame does this: avg(trips) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW).',
    solution: `WITH daily AS (
  SELECT date(started_at) AS day, count(*) AS trips FROM trips WHERE started_at < '2025-02-01' GROUP BY day
)
SELECT day, trips, avg(trips) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) FROM daily ORDER BY day;`,
  },
];
