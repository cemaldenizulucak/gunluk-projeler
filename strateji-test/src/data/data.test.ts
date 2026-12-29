import { setupSchema, start, toHash } from '../state/schema';
import { loadMarket } from './binance';
import { parseCsv, tradesCsv } from './csv';
import { PRESETS } from './presets';
import { sampleCandles } from './sample';
import { backtest } from '../engine/backtest';

const rows = (line: (day: string, i: number) => string, count = 60) =>
  Array.from({ length: count }, (_, i) => line(new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), i)).join('\n');

describe('CSV files', () => {
  it('finds columns by name, in any order, and sorts by date', () => {
    const text = `Volume,Close,Low,High,Open,Date\n${rows((d) => `5,11,9,12,10,${d}`).split('\n').reverse().join('\n')}`;
    const c = parseCsv(text);
    expect(c.time[0]).toBe(Date.UTC(2024, 0, 1));
    expect([c.open[0], c.high[0], c.low[0], c.close[0], c.volume[0]]).toEqual([10, 12, 9, 11, 5]);
  });

  it('reads semicolons with decimal commas, and files without a heading', () => {
    expect(parseCsv(`date;open;high;low;close\n${rows((d) => `${d};1,5;1,8;1,2;1,6`)}`).close[3]).toBe(1.6);
    const split = parseCsv(rows((d) => `${d.replaceAll('-', '.')},09:30,1,2,1,2,7`));
    expect(split.time[1]).toBe(Date.UTC(2024, 0, 2, 9, 30));
    expect(split.volume[0]).toBe(7);
  });

  it('understands seconds, milliseconds and time zones', () => {
    const head = 'time,open,high,low,close\n';
    expect(parseCsv(head + rows((_, i) => `${1704067200 + i * 60},1,1,1,1`)).time[1]).toBe(1704067260000);
    expect(parseCsv(head + rows((_, i) => `${1704067200000 + i * 60000},1,1,1,1`)).time[1]).toBe(1704067260000);
    expect(parseCsv(head + rows((d) => `${d}T03:00:00+03:00,1,1,1,1`)).time[0]).toBe(Date.UTC(2024, 0, 1));
  });

  it.each([
    ['', 'The file is empty.'],
    ['hello', 'No columns found'],
    ['date,open,high,low\n2024-01-01,1,1,1', 'No columns found'],
    ['date,open,high,low,volume\n2024-01-01,1,1,1,1', 'Missing column: close.'],
    ['date,open,high,low,close\n2024-02-31,1,1,1,1', 'Line 2: the date is not readable.'],
    ['date,open,high,low,close\n2024-01-01,5,4,1,2', 'Line 2: high and low do not enclose open and close.'],
    ['date,open,high,low,close\n2024-01-01,1,1,1,1\n2024-01-01,1,1,1,1', 'Line 3: this date appears twice.'],
    ['date,open,high,low,close\n2024-01-01,1,1,1,1', 'Only 1 bars found'],
  ])('explains what is wrong with %j', (text, message) => {
    expect(() => parseCsv(text)).toThrow(message);
  });

  it('writes one line per trade', () => {
    const c = sampleCandles();
    const result = backtest(c, PRESETS[0]!.setup);
    const lines = tradesCsv(c, result, 'long').split('\n');
    expect(lines).toHaveLength(result.trades.length + 1);
    expect(lines[1]!.split(',')).toHaveLength(lines[0]!.split(',').length);
  });
});

describe('prices from Binance', () => {
  const HOUR = 3_600_000;
  const now = 5000 * HOUR + 1;
  /** Answers like the real address: bars up to endTime, oldest first, the last one still forming. */
  const serve = (available = 1e6) => vi.fn(async (url: string) => {
    const q = new URL(url).searchParams;
    const last = Math.floor(Number(q.get('endTime') ?? now) / HOUR);
    const bars = Array.from({ length: Number(q.get('limit')) }, (_, i) => last - Number(q.get('limit')) + 1 + i).filter((h) => h > 5000 - available);
    return new Response(JSON.stringify(bars.map((h) => [h * HOUR, '2', '3', '1', '2', '10', (h + 1) * HOUR - 1, '0', 1, '0', '0', '0'])));
  });
  const load = (bars: number) => loadMarket({ symbol: 'BTC', interval: '1h', bars }, new AbortController().signal, now);

  it('joins pages without gaps or repeats and leaves out the bar that is still forming', async () => {
    vi.stubGlobal('fetch', serve());
    const c = await load(3000);
    expect(c.time).toHaveLength(3000);
    expect(c.time[2999]).toBe(4999 * HOUR);
    c.time.forEach((t, i) => i && expect(t - c.time[i - 1]!).toBe(HOUR));
  });

  it('is content with fewer bars when the coin is young', async () => {
    vi.stubGlobal('fetch', serve(1200));
    expect((await load(3000)).time).toHaveLength(1199);
  });

  it('explains failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(load(1000)).rejects.toThrow('can’t be reached');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429 })));
    await expect(load(1000)).rejects.toThrow('Wait a minute');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>')));
    await expect(load(1000)).rejects.toThrow('can’t read');
  });
});

describe('links and saved work', () => {
  const work = { setup: PRESETS[3]!.setup, source: { type: 'market' as const, symbol: 'ETH', interval: '4h' as const, bars: 3000 } };

  it('accepts its own presets and survives the trip through a link', () => {
    for (const p of PRESETS) expect(setupSchema.safeParse(p.setup).success).toBe(true);
    expect(start(toHash(work))).toEqual({ work, note: null });
  });

  it('refuses damaged links and values outside the limits', () => {
    expect(start(toHash(work).slice(0, -20)).note).toContain('damaged');
    const huge = structuredClone(work);
    huge.setup.exit.rules[0]!.right.args = [1e9];
    expect(start(toHash(huge)).work).toBeNull();
  });
});
