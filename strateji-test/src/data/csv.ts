import type { Candles, Result } from '../engine/types';
import { fromRows, rowProblem } from './candles';

export const MIN_BARS = 50;
export const MAX_BARS = 100_000;

const NAMES = {
  time: ['time', 'date', 'datetime', 'timestamp', 'open time', 'opentime', 'unix'],
  open: ['open'], high: ['high'], low: ['low'], close: ['close', 'last'], volume: ['volume', 'vol', 'tickvol', 'tick volume'],
};

function readTime(text: string) {
  if (/^\d{9,}(\.\d+)?$/.test(text)) {
    let value = Number(text);
    // Seconds, milliseconds and microseconds are told apart by size.
    if (value < 1e11) value *= 1000;
    while (value > 1e14) value /= 1000;
    return Math.floor(value);
  }
  const parts = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (!parts) return NaN;
  const [, y, m, d, h = '0', min = '0', s = '0', zone = 'Z'] = parts;
  const time = Date.UTC(+y!, +m! - 1, +d!, +h, +min, +s);
  if (new Date(Date.UTC(+y!, +m! - 1, +d!)).getUTCDate() !== +d! || +m! > 12) return NaN;
  const offset = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  return offset ? time - (offset[1] === '-' ? -1 : 1) * (+offset[2]! * 60 + +offset[3]!) * 60_000 : time;
}

/** Reads candle files as exported by most exchanges and charting tools. Throws an Error with a readable reason. */
export function parseCsv(text: string): Candles {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).map((l, i) => ({ text: l.trim(), number: i + 1 })).filter((l) => l.text);
  if (!lines.length) throw new Error('The file is empty.');
  const head = lines[0]!.text;
  const mark = ['\t', ';', ','].find((m) => head.split(m).length >= 5);
  if (!mark) throw new Error('No columns found. The file needs date, open, high, low and close, separated by commas, semicolons or tabs.');
  const split = (line: string) => line.split(mark).map((c) => c.trim().replace(/^["'<]+|["'>]+$/g, ''));

  const names = split(head).map((n) => n.toLowerCase());
  const at = (wanted: string[]) => names.findIndex((n) => wanted.includes(n));
  let columns = { time: at(NAMES.time), open: at(NAMES.open), high: at(NAMES.high), low: at(NAMES.low), close: at(NAMES.close), volume: at(NAMES.volume) };
  // Some tools write date and clock into two columns.
  let clock = names.includes('date') && names.includes('time') ? names.indexOf('time') : -1;
  if (clock >= 0) columns.time = names.indexOf('date');
  let rows = lines.slice(1);
  if (names.every((n) => !/^[a-z]/.test(n))) {
    clock = /^\d{1,2}:\d{2}/.test(names[1]!) ? 1 : -1;
    const shift = clock === 1 ? 1 : 0;
    columns = { time: 0, open: 1 + shift, high: 2 + shift, low: 3 + shift, close: 4 + shift, volume: names.length > 5 + shift ? 5 + shift : -1 };
    rows = lines;
  }
  const missing = (['time', 'open', 'high', 'low', 'close'] as const).filter((k) => columns[k] < 0);
  if (missing.length) throw new Error(`Missing column: ${missing.map((m) => (m === 'time' ? 'date' : m)).join(', ')}.`);

  const number = (cell: string | undefined) => {
    if (!cell) return NaN;
    return Number(mark === ',' ? cell : cell.includes(',') && !cell.includes('.') ? cell.replace(',', '.') : cell.replaceAll(',', ''));
  };
  const seen = new Map<number, number[]>();
  for (const line of rows) {
    const cells = split(line.text);
    const stamp = clock >= 0 ? `${cells[columns.time]} ${cells[clock]}` : (cells[columns.time] ?? '');
    const row = [readTime(stamp), number(cells[columns.open]), number(cells[columns.high]), number(cells[columns.low]), number(cells[columns.close]), columns.volume < 0 ? 0 : number(cells[columns.volume])];
    const problem = rowProblem(row);
    if (problem) throw new Error(`Line ${line.number}: ${problem}.`);
    if (seen.has(row[0]!)) throw new Error(`Line ${line.number}: this date appears twice.`);
    seen.set(row[0]!, row);
  }
  if (seen.size < MIN_BARS) throw new Error(`Only ${seen.size} bars found. A test needs at least ${MIN_BARS}.`);
  if (seen.size > MAX_BARS) throw new Error(`The file has ${seen.size.toLocaleString('en')} bars. The limit is ${MAX_BARS.toLocaleString('en')}.`);
  return fromRows([...seen.values()].sort((a, b) => a[0]! - b[0]!));
}

export function tradesCsv(candles: Candles, { trades }: Result, direction: string) {
  const time = (bar: number) => new Date(candles.time[bar]!).toISOString();
  return [
    'number,direction,entry_time,entry_price,exit_time,exit_price,quantity,profit,profit_percent,costs,exit_reason',
    ...trades.map((t, i) => [i + 1, direction, time(t.entryBar), t.entryPrice, time(t.exitBar), t.exitPrice, t.quantity, t.profit, t.profitShare * 100, t.costs, t.reason].join(',')),
  ].join('\n');
}
