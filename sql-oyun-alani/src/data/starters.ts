import type { DbId } from './databases';

/** What the editor shows the first time a database is opened. */
export const STARTERS: Record<DbId, string> = {
  coffee: `-- Which coffees earned the most?
SELECT c.name, c.roast, sum(i.bags) AS bags, round(sum(i.bags * i.unit_price), 2) AS revenue
FROM order_items i
JOIN coffees c ON c.id = i.coffee_id
JOIN orders o ON o.id = i.order_id
WHERE o.status <> 'cancelled'
GROUP BY c.id
ORDER BY revenue DESC;

-- Revenue per month, with a running total (window function)
SELECT substr(ordered_on, 1, 7) AS month,
       round(sum(total), 2) AS revenue,
       round(sum(sum(total)) OVER (ORDER BY substr(ordered_on, 1, 7)), 2) AS running_total
FROM order_totals
WHERE status <> 'cancelled'
GROUP BY month;

-- Press Explain on this one, then create the index below and explain it again
SELECT * FROM orders WHERE customer_id = 42 ORDER BY ordered_on;

CREATE INDEX IF NOT EXISTS orders_by_customer ON orders (customer_id, ordered_on);
`,
  bikes: `-- Do people ride less when it rains?
SELECT CASE WHEN w.rain_mm = 0 THEN 'dry' WHEN w.rain_mm <= 5 THEN 'light rain' ELSE 'heavy rain' END AS weather,
       count(DISTINCT w.day) AS days,
       round(count(t.id) * 1.0 / count(DISTINCT w.day), 1) AS trips_per_day
FROM weather w
LEFT JOIN trips t ON date(t.started_at) = w.day
GROUP BY weather
ORDER BY trips_per_day DESC;

-- All 20,000 trips: the grid only draws the rows you can see
SELECT t.started_at, a.name AS from_station, b.name AS to_station, t.minutes, t.rider
FROM trips t
JOIN stations a ON a.id = t.start_station_id
JOIN stations b ON b.id = t.end_station_id
ORDER BY t.started_at;

-- This one never ends. Run it, then press Stop.
WITH RECURSIVE forever(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM forever)
SELECT count(*) FROM forever;
`,
  own: `-- An empty database. Import a CSV, open a .sqlite file, or start with:
CREATE TABLE books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  pages INTEGER
);
INSERT INTO books (title, pages) VALUES ('The Long Index', 412), ('Null and Void', 268);
SELECT * FROM books;
`,
};
