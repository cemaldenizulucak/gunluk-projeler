import { detectDateOrder, detectDecimal, parseDate, parseNumber, readTable, toCsv } from './csv';
import {
  guessKind,
  guessMapping,
  guessReading,
  mergeInto,
  missingFields,
  readTrades,
} from './import';
import { sampleTrades } from './sample';
import { problems, type Trade } from './trade';

/** What the dialog does when nobody changes a guess. */
function importText(text: string) {
  const table = readTable(text)!;
  const kind = guessKind(table.headers);
  const mapping = guessMapping(table.headers, kind);
  expect(missingFields(mapping, kind)).toEqual([]);
  return { kind, ...readTrades(table, kind, mapping, guessReading(table, mapping)) };
}
const withIds = (drafts: ReturnType<typeof importText>['drafts']): Trade[] =>
  drafts.map((d, i) => ({ ...d, id: `i${i}` }));

describe('reading CSV', () => {
  it('handles quotes, line breaks in cells, blank lines and line numbers', () => {
    const t = readTable('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\n3,4\r\n')!;
    expect(t.headers).toEqual(['a', 'b']);
    expect(t.rows).toEqual([
      { line: 2, cells: ['x, "y"', '1\n2'] },
      { line: 5, cells: ['3', '4'] },
    ]);
  });
  it('finds the delimiter, also when decimals use commas', () => {
    expect(readTable('a;b;c\n1,5;2,5;3,5')!.headers).toHaveLength(3);
    expect(readTable('a\tb\n1\t2')!.rows[0].cells).toEqual(['1', '2']);
    expect(readTable('sep=;\na;b\n1;2')!.rows[0]).toEqual({ line: 3, cells: ['1', '2'] });
  });
  it('numbers repeated headers and refuses text without columns', () => {
    expect(readTable('Time,Price,Time,Price\n1,2,3,4')!.headers).toEqual([
      'Time',
      'Price',
      'Time (2)',
      'Price (2)',
    ]);
    expect(readTable('hello')).toBeNull();
    expect(readTable('')).toBeNull();
  });
});

describe('numbers', () => {
  it.each([
    ['1,234.50', '.', 1234.5],
    ['1.234,50', ',', 1234.5],
    ['$1,200', '.', 1200],
    ['-$3.10', '.', -3.1],
    ['(3.10)', '.', -3.1],
    ['1 234,5 €', ',', 1234.5],
    ['−2', '.', -2],
    ["1'000.5", '.', 1000.5],
  ] as const)('reads %s', (text, decimal, value) => {
    expect(parseNumber(text, decimal)).toBe(value);
  });
  it.each(['', 'abc', '1.2.3', '--1', '1e5x2'])('refuses "%s"', (text) => {
    expect(parseNumber(text, '.')).toBeNull();
  });
  it('decides on the decimal sign from the numbers that leave no doubt', () => {
    expect(detectDecimal(['1,234', '40,5'])).toBe(',');
    expect(detectDecimal(['1,234', '2,500.75'])).toBe('.');
    expect(detectDecimal(['1.234', '1.234.567'])).toBe(',');
    expect(detectDecimal(['0,125'])).toBe(',');
    expect(detectDecimal(['100', '1.234'])).toBe('.');
  });
});

describe('dates', () => {
  it.each([
    ['2026-12-24T09:05:33Z', 'dmy', '2026-12-24T09:05'],
    ['2026.12.24 09:05', 'mdy', '2026-12-24T09:05'],
    ['24.12.2026 9:05', 'dmy', '2026-12-24T09:05'],
    ['12/24/26, 9:05 PM', 'mdy', '2026-12-24T21:05'],
    ['12/24/2026 12:00 AM', 'mdy', '2026-12-24T00:00'],
    ['2026-12-24', 'dmy', '2026-12-24T00:00'],
  ] as const)('reads %s', (text, order, value) => {
    expect(parseDate(text, order)).toBe(value);
  });
  it.each(['31.02.2026', '2026-13-01', '2026-12-24 25:00', 'yesterday', '2026-12-24 13:00 PM'])(
    'refuses %s',
    (text) => {
      expect(parseDate(text, 'dmy')).toBeNull();
    },
  );
  it('says when the order of day and month is a guess', () => {
    expect(detectDateOrder(['03/04/2026', '03/25/2026'])).toEqual({ order: 'mdy', certain: true });
    expect(detectDateOrder(['03/04/2026', '25/03/2026'])).toEqual({ order: 'dmy', certain: true });
    expect(detectDateOrder(['03.04.2026'])).toEqual({ order: 'dmy', certain: true });
    expect(detectDateOrder(['03/04/2026'])).toEqual({ order: 'mdy', certain: false });
  });
});

describe('importing', () => {
  it('reads a platform report that repeats "Time" and "Price"', () => {
    const { kind, drafts, issues } = importText(
      'Time,Type,Volume,Symbol,Price,S / L,Time,Price,Commission\n' +
        '2026.12.01 10:00,buy,2,eurusd,1.1000,1.0950,2026.12.01 12:00,1.1100,-3\n' +
        '2026.12.02 10:00,sell,1,eurusd,1.1000,1.0900,2026.12.02 12:00,1.0850,-3\n',
    );
    expect(kind).toBe('trades');
    expect(drafts[0]).toMatchObject({
      symbol: 'EURUSD',
      side: 'long',
      entry: 1.1,
      exit: 1.11,
      stop: 1.095,
      fees: 3,
    });
    // The stop of the short was trailed into profit: it no longer shows what was risked.
    expect(drafts[1].stop).toBeNull();
    expect(issues).toEqual([expect.objectContaining({ line: 3, skipped: false })]);
  });
  it('joins orders in a file that lists the newest first, in the right order within a minute', () => {
    const { kind, drafts } = importText(
      'Date;Symbol;Side;Qty;Price;Fee\n' +
        '01.12.2026 10:00;ABC;Sell;1;12,5;0,1\n' +
        '01.12.2026 10:00;ABC;Buy;1;10,5;0,1\n' +
        '30.11.2026 10:00;XYZ;Buy;1;1,5;0,1\n',
    );
    expect(kind).toBe('fills');
    expect(drafts.map((d) => [d.symbol, d.side, d.exit])).toEqual([
      ['XYZ', 'long', null],
      ['ABC', 'long', 12.5],
    ]);
  });
  it('skips a bad row with its line and the reason, and keeps the others', () => {
    const { drafts, issues } = importText(
      'Symbol,Side,Quantity,Entry,Exit,Opened,Closed\n' +
        'A,long,1,10,11,2026-12-01 10:00,2026-12-01 11:00\n' +
        'B,long,x,10,11,2026-12-01 10:00,2026-12-01 11:00\n' +
        'C,maybe,1,10,11,2026-12-01 10:00,2026-12-01 11:00\n' +
        'D,long,1,10,11,2026-12-01 10:00,2026-12-01 09:00\n',
    );
    expect(drafts.map((d) => d.symbol)).toEqual(['A']);
    expect(issues.map((i) => i.line)).toEqual([3, 4, 5]);
    expect(issues[0].message).toContain('“x” is not a number');
  });
  it('gives back exactly what was exported, and defuses spreadsheet formulas', () => {
    const drafts = sampleTrades('2026-12-25').slice(0, 40);
    drafts[0] = { ...drafts[0], note: '=HYPERLINK("http://x")', tags: ['-late', 'b c'] };
    drafts[1] = { ...drafts[1], exit: null, closedAt: null, note: 'two\nlines, "quoted"' };
    const csv = toCsv(withIds(drafts));
    expect(csv).toContain(`"'=HYPERLINK`);
    expect(importText(csv).drafts).toEqual(drafts);
  });
});

describe('importing twice', () => {
  const [a, b] = sampleTrades('2026-12-25');
  it('adds nothing the second time', () => {
    const merge = mergeInto(withIds([a, b]), [a, b]);
    expect(merge).toEqual({ added: [], closing: [], duplicates: 2 });
  });
  it('keeps two equal trades from one file, and adds only the missing one later', () => {
    expect(mergeInto([], [a, a]).added).toHaveLength(2);
    expect(mergeInto(withIds([a]), [a, a])).toMatchObject({ added: [a], duplicates: 1 });
  });
  it('closes a position that was still open', () => {
    const merge = mergeInto(withIds([{ ...a, exit: null, closedAt: null }]), [a]);
    expect(merge.added).toEqual([]);
    expect(merge.closing).toEqual([{ id: 'i0', draft: a }]);
  });
});

describe('sample', () => {
  it('is valid and the same on every day of a week', () => {
    const friday = sampleTrades('2026-12-25');
    expect(friday.every((t) => !Object.keys(problems(t)).length)).toBe(true);
    expect(friday).toEqual(sampleTrades('2026-12-20'));
    expect(friday.every((t) => t.closedAt! < '2026-12-25')).toBe(true);
  });
});
