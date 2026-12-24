import { columnNames, convert, detectDelimiter, inferType, inspectCsv, parseCsv } from './csv';

describe('parseCsv', () => {
  it('handles quotes, line breaks in fields, CRLF, a BOM and blank lines', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n,\r\n', ',')).toEqual([['a', 'b'], ['x, "y"\nz', '2'], ['', '']]);
  });
  it('keeps the last row without a line break and tolerates an unclosed quote', () => {
    expect(parseCsv('a,b\n1,"2', ',')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('stops at the row limit', () => {
    expect(parseCsv('1\n2\n3', ',', 2)).toEqual([['1'], ['2']]);
  });
});

it('detects the delimiter, even when values contain commas', () => {
  expect(detectDelimiter('a;b\n1,5;2,5\n3,5;4,5')).toBe(';');
  expect(detectDelimiter('a\tb\n1\t2')).toBe('\t');
  expect(detectDelimiter('single\ncolumn')).toBe(',');
});

describe('types', () => {
  it.each([
    [['1', '', '-20'], ',', 'INTEGER'],
    [['1', '2.5', '1e3'], ',', 'REAL'],
    [['1,5', '2'], ';', 'REAL'],
    [['007', '12'], ',', 'TEXT'], // codes keep their zeros
    [['9007199254740993'], ',', 'TEXT'], // would lose digits as a number
    [['1', 'x'], ',', 'TEXT'],
    [['', ''], ',', 'TEXT'],
  ])('%j with "%s" is %s', (values, delimiter, type) => expect(inferType(values, delimiter)).toBe(type));

  it('converts by column type', () => {
    expect(convert('1,5', 'REAL', ';')).toBe(1.5);
    expect(convert('  ', 'TEXT', ',')).toBeNull();
    expect(convert('n/a', 'INTEGER', ',')).toBe('n/a');
    expect(convert(undefined, 'REAL', ',')).toBeNull();
  });
});

it('makes safe, unique column names', () => {
  expect(columnNames(['Unit Price (€)', 'İlçe Adı', '', '2025', 'x', 'X'])).toEqual(['unit_price', 'ilce_adi', 'column_3', 'c_2025', 'x', 'x_2']);
});

it('inspects a file: header, types, ragged rows', () => {
  const result = inspectCsv('city,people\nIzmir,4\nGhent\n');
  expect(result).toMatchObject({ hasHeader: true, rowCount: 2, ragged: 1, columns: [{ name: 'city', type: 'TEXT' }, { name: 'people', type: 'INTEGER' }] });
  expect(inspectCsv('1,2\n3,4').hasHeader).toBe(false);
  expect(() => inspectCsv('\n')).toThrow('no rows');
});
