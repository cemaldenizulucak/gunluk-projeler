import type { Database, SqlValue } from 'sql.js';
import { insertRows } from './insert';
import { createRandom, isoDay } from './random';

const STATIONS: [string, string][] = [
  ['Central Station', 'Centre'], ['Market Hall', 'Centre'], ['Opera', 'Centre'], ['Old Mint', 'Centre'], ['City Library', 'Centre'],
  ['North Gate', 'North'], ['Brewery Yard', 'North'], ['Observatory', 'North'], ['Linden Park', 'North'],
  ['Harbour', 'Waterfront'], ['Fish Pier', 'Waterfront'], ['Lighthouse', 'Waterfront'], ['Boat Club', 'Waterfront'], ['Sand Bank', 'Waterfront'],
  ['University', 'East'], ['Botanic Garden', 'East'], ['Science Campus', 'East'], ['Tram Depot', 'East'],
  ['Hospital', 'South'], ['Stadium', 'South'], ['Water Tower', 'South'], ['Cable Street', 'South'], ['Mill Bridge', 'South'],
  ['Airport Road', 'South'],
];
const TRIPS = 20_000;
const HOURS = [1, 1, 0, 0, 0, 2, 6, 14, 20, 11, 8, 9, 12, 11, 10, 12, 17, 24, 20, 13, 9, 6, 4, 2];

const SCHEMA = `
CREATE TABLE stations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  district TEXT NOT NULL,
  docks INTEGER NOT NULL
);
CREATE TABLE bikes (
  id INTEGER PRIMARY KEY,
  model TEXT NOT NULL CHECK (model IN ('classic', 'electric')),
  bought_on TEXT NOT NULL,
  in_service INTEGER NOT NULL
);
CREATE TABLE weather (
  day TEXT PRIMARY KEY,
  temp_c REAL NOT NULL,
  rain_mm REAL NOT NULL
);
CREATE TABLE trips (
  id INTEGER PRIMARY KEY,
  bike_id INTEGER NOT NULL REFERENCES bikes (id),
  start_station_id INTEGER NOT NULL REFERENCES stations (id),
  end_station_id INTEGER NOT NULL REFERENCES stations (id),
  started_at TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  rider TEXT NOT NULL CHECK (rider IN ('member', 'casual'))
);
`;

export function buildBikes(db: Database): void {
  const random = createRandom(77);
  const stations = STATIONS.map(([name, district], i): SqlValue[] => [i + 1, name, district, random.int(4, 14) * 2]);
  const bikes = Array.from({ length: 180 }, (_, i): SqlValue[] => [
    i + 1,
    i % 3 === 0 ? 'electric' : 'classic',
    isoDay('2023-03-01', i * 3),
    random.next() < 0.08 ? 0 : 1,
  ]);
  const weather = Array.from({ length: 365 }, (_, day): SqlValue[] => {
    const temp = 12 - 11 * Math.cos(((day - 20) / 365) * 2 * Math.PI) + (random.next() - 0.5) * 8;
    return [isoDay('2025-01-01', day), Math.round(temp * 10) / 10, random.next() < 0.33 ? Math.round(random.next() ** 2 * 240) / 10 : 0];
  });

  // Warm, dry days get more trips.
  const dayWeights = weather.map((w) => Math.max(4, 10 + Number(w[1])) * (Number(w[2]) > 5 ? 0.45 : Number(w[2]) > 0 ? 0.75 : 1));
  const perDay = new Array<number>(365).fill(0);
  for (let i = 0; i < TRIPS; i++) perDay[random.weighted(dayWeights)]!++;
  const stationWeights = stations.map((s) => Number(s[3]) * (0.5 + random.next()));

  const trips: SqlValue[][] = [];
  perDay.forEach((count, day) => {
    const date = String(weather[day]![0]);
    const starts = Array.from({ length: count }, () => {
      const hour = String(random.weighted(HOURS)).padStart(2, '0');
      return `${date} ${hour}:${String(random.int(0, 59)).padStart(2, '0')}`;
    }).sort();
    for (const start of starts) {
      const casual = random.next() < 0.28;
      const from = random.weighted(stationWeights);
      const to = casual && random.next() < 0.25 ? from : random.weighted(stationWeights);
      const minutes = Math.round(4 + random.next() ** 2 * (casual ? 70 : 32));
      trips.push([trips.length + 1, random.int(1, 180), from + 1, to + 1, start, minutes, casual ? 'casual' : 'member']);
    }
  });

  db.exec('BEGIN');
  db.exec(SCHEMA);
  insertRows(db, 'stations', stations);
  insertRows(db, 'bikes', bikes);
  insertRows(db, 'weather', weather);
  insertRows(db, 'trips', trips);
  db.exec('COMMIT');
}
