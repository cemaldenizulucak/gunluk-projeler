import { decodeText, formatMs, formatValue, toCsv, toJson, toTsv } from './format';
import { decodeShare, encodeShare } from './share';
import { readSetting, writeSetting } from './storage';

describe('exports', () => {
  const columns = ['a', 'a'];
  const rows = [['x,"y"', null], ['line\nbreak', 9007199254740993n]];
  it('writes CSV with quotes', () => expect(toCsv(columns, rows)).toBe('a,a\r\n"x,""y""",\r\n"line\nbreak",9007199254740993\r\n'));
  it('writes TSV on single lines', () => expect(toTsv(columns, rows)).toBe('a\ta\nx,"y"\t\nline break\t9007199254740993'));
  it('writes JSON with unique keys and exact integers', () =>
    expect(JSON.parse(toJson(columns, rows))).toEqual([{ a: 'x,"y"', a_2: null }, { a: 'line\nbreak', a_2: '9007199254740993' }]));
});

it('formats values and times', () => {
  expect(formatValue(null)).toBe('NULL');
  expect(formatValue(new Uint8Array([0, 255]))).toBe("x'00ff' (2 bytes)");
  expect([0.4, 12.3, 1500].map(formatMs)).toEqual(['<1 ms', '12 ms', '1.50 s']);
});

it('reads UTF-8 and falls back to windows-1254', () => {
  expect(decodeText(new TextEncoder().encode('şehir'))).toBe('şehir');
  expect(decodeText(new Uint8Array([0xfe, 0x65, 0x68, 0x69, 0x72]))).toBe('şehir');
});

describe('share links', () => {
  it('round-trips any text', () => {
    const sql = "SELECT 'ğ → 日本' AS a, 1+1 -- ?&#";
    expect(decodeShare(encodeShare('bikes', sql))).toEqual({ db: 'bikes', sql });
  });
  it.each(['', '#', '#db=coffee', '#db=evil&q=YQ', '#db=coffee&q=%%%', '#db=coffee&q=_w'])('ignores %j', (hash) => expect(decodeShare(hash)).toBeNull());
});

it('settings fall back when damaged', () => {
  writeSetting('n', 5);
  const number = (v: unknown) => (typeof v === 'number' ? v : undefined);
  expect(readSetting('n', number, 1)).toBe(5);
  localStorage.setItem('rowlight:n', '{oops');
  expect(readSetting('n', number, 1)).toBe(1);
});
