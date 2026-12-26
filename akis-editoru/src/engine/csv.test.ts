import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('reads numbers, text and empty cells', () => {
    expect(parseCsv('city,visitors\nIzmir,120\r\nLisbon,\n\n')).toEqual({ columns: ['city', 'visitors'], rows: [['Izmir', 120], ['Lisbon', null]] });
  });
  it('handles quotes, line breaks inside quotes and a byte order mark', () => {
    expect(parseCsv('\uFEFFa,b\n"x, ""y""","1\n2"')).toEqual({ columns: ['a', 'b'], rows: [['x, "y"', '1\n2']] });
  });
  it('detects semicolons with decimal commas', () => {
    expect(parseCsv('ürün;fiyat\nekmek;12,5').rows).toEqual([['ekmek', 12.5]]);
  });
  it('keeps codes with leading zeros as text', () => {
    expect(parseCsv('zip,n\n01234,0.5').rows).toEqual([['01234', 0.5]]);
  });
  it('gives every column a name of its own', () => {
    expect(parseCsv('a,a,\n1,2,3').columns).toEqual(['a', 'a 2', 'Column 3']);
  });
  it('fills short lines and explains broken input', () => {
    expect(parseCsv('a,b\n1').rows).toEqual([[1, null]]);
    expect(() => parseCsv('  ')).toThrow('Paste CSV text');
    expect(() => parseCsv('a\n"x')).toThrow('never closed');
  });
});
