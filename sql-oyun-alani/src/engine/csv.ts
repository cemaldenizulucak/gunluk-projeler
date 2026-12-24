import type { ColumnType, CsvInspection } from './types';

const DELIMITERS = [',', ';', '\t', '|'];

/** RFC 4180 parser: quoted fields may hold delimiters, line breaks and doubled quotes. */
export function parseCsv(text: string, delimiter: string, maxRows = Infinity): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const endRow = () => {
    row.push(field);
    field = '';
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  while (i < text.length && rows.length < maxRows) {
    const ch = text[i]!;
    if (ch === '"' && field === '') {
      i++;
      for (;;) {
        const close = text.indexOf('"', i);
        if (close < 0) {
          field += text.slice(i);
          i = text.length;
          break;
        }
        field += text.slice(i, close);
        i = close + 1;
        if (text[i] !== '"') break;
        field += '"';
        i++;
      }
      // Anything between the closing quote and the next delimiter is kept as it is.
      while (i < text.length && text[i] !== delimiter && text[i] !== '\n' && text[i] !== '\r') field += text[i++];
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      endRow();
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      const start = i;
      while (i < text.length && text[i] !== delimiter && text[i] !== '\n' && text[i] !== '\r') i++;
      field += text.slice(start, i);
    }
  }
  if (rows.length < maxRows && (field !== '' || row.length > 0)) endRow();
  return rows;
}

/** The delimiter that splits the first rows into the same number of columns, preferring more columns. */
export function detectDelimiter(text: string): string {
  let best = ',';
  let bestScore = 0;
  for (const delimiter of DELIMITERS) {
    const rows = parseCsv(text, delimiter, 20);
    const width = rows[0]?.length ?? 0;
    if (width < 2) continue;
    const score = (rows.filter((row) => row.length === width).length / rows.length) * 100 + width;
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

const INTEGER = /^[+-]?(0|[1-9]\d*)$/;
const REAL = /^[+-]?(0|[1-9]\d*)?\.?\d+([eE][+-]?\d+)?$/;
const REAL_COMMA = /^[+-]?(0|[1-9]\d*),\d+$/;
const LEADING_ZERO = /^[+-]?0\d/;

/** 12,5 is a number only in files that do not use the comma to separate columns. */
function isNumeric(value: string, delimiter: string): boolean {
  if (LEADING_ZERO.test(value)) return false; // 007 is a code, not a number
  return REAL.test(value) || (delimiter !== ',' && REAL_COMMA.test(value));
}

export function inferType(values: Iterable<string>, delimiter: string): ColumnType {
  let type: ColumnType = 'INTEGER';
  let seen = false;
  for (const raw of values) {
    const value = raw.trim();
    if (value === '') continue;
    seen = true;
    if (type === 'INTEGER' && INTEGER.test(value) && Number.isSafeInteger(Number(value))) continue;
    if (!isNumeric(value, delimiter) || (INTEGER.test(value) && !Number.isSafeInteger(Number(value)))) return 'TEXT';
    type = 'REAL';
  }
  return seen ? type : 'TEXT';
}

export function convert(raw: string | undefined, type: ColumnType, delimiter: string): string | number | null {
  if (raw === undefined || raw.trim() === '') return null;
  if (type === 'TEXT') return raw;
  const value = raw.trim();
  if (!isNumeric(value, delimiter)) return raw; // SQLite keeps text that does not fit the column type
  return Number(delimiter === ',' ? value : value.replace(',', '.'));
}

/** Safe, unique column names: "Unit Price (€)" → unit_price. */
export function columnNames(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((raw, i) => {
    let base = raw
      .trim()
      .toLowerCase()
      .replaceAll('ı', 'i')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, '_')
      .replace(/^_+|_+$/g, '');
    if (!base) base = `column_${i + 1}`;
    if (/^\d/.test(base)) base = `c_${base}`;
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base}_${n}`;
    used.add(name);
    return name;
  });
}

export function inspectCsv(text: string, options: { delimiter?: string; hasHeader?: boolean } = {}): CsvInspection {
  const delimiter = options.delimiter ?? detectDelimiter(text);
  const rows = parseCsv(text, delimiter);
  const first = rows[0];
  if (!first) throw new Error('This file has no rows.');
  // A header is a first row without numbers; the user can change this in the dialog.
  const hasHeader = options.hasHeader ?? first.every((value) => value.trim() !== '' && !isNumeric(value.trim(), delimiter));
  const body = hasHeader ? rows.slice(1) : rows;
  const names = columnNames(hasHeader ? first : first.map(() => ''));
  return {
    delimiter,
    hasHeader,
    columns: names.map((name, i) => ({ name, type: inferType(body.map((row) => row[i] ?? ''), delimiter) })),
    preview: body.slice(0, 6),
    rowCount: body.length,
    ragged: body.filter((row) => row.length !== first.length).length,
  };
}
