import { FlowError, uniqueName, type Cell, type Table } from './values';

export const MAX_CSV_LENGTH = 1_000_000;
const SEPARATORS = [',', ';', '\t'];

/** Splits CSV text into records. Handles quotes, doubled quotes and line breaks inside quotes. */
function splitRecords(text: string, separator: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  const endRecord = () => {
    record.push(field);
    if (record.some((value) => value.trim() !== '')) records.push(record);
    record = [];
    field = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && field.trim() === '') {
      quoted = true;
      field = '';
    } else if (char === separator) {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRecord();
    } else field += char;
  }
  if (quoted) throw new FlowError('A quote in the CSV is never closed');
  endRecord();
  return records;
}

function parseCell(raw: string, decimalComma: boolean): Cell {
  const text = raw.trim();
  if (text === '') return null;
  const candidate = decimalComma ? text.replace(',', '.') : text;
  // A leading zero means a code such as a postcode, not a number.
  return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(candidate) ? Number(candidate) : text;
}

export function parseCsv(source: string): Table {
  const text = source.replace(/^\uFEFF/, '');
  if (text.trim() === '') throw new FlowError('Paste CSV text or open a file');
  if (text.length > MAX_CSV_LENGTH) throw new FlowError('The CSV is larger than 1 MB');
  const firstLine = text.slice(0, text.search(/[\r\n]|$/));
  const count = (separator: string) => firstLine.split(separator).length;
  const separator = SEPARATORS.reduce((best, candidate) => (count(candidate) > count(best) ? candidate : best));
  const [header = [], ...records] = splitRecords(text, separator);
  const columns: string[] = [];
  header.forEach((name, index) => columns.push(uniqueName(name.trim() || `Column ${index + 1}`, columns)));
  const decimalComma = separator !== ',';
  return { columns, rows: records.map((record) => columns.map((_, index) => parseCell(record[index] ?? '', decimalComma))) };
}
