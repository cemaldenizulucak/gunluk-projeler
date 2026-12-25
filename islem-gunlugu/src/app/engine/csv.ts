import type { Trade } from './trade';

export interface Table {
  headers: string[];
  rows: { line: number; cells: string[] }[];
}

const DELIMITERS = [',', ';', '\t', '|'];

/** Splits CSV text into records, with the line in the file each one starts on. */
export function parseCsv(text: string, delimiter: string): { line: number; cells: string[] }[] {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let startLine = 1;
  const endRecord = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') line++;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (ch === '\n') {
      endRecord();
      startLine = line;
    } else if (ch !== '\r') cell += ch;
  }
  endRecord();
  return records;
}

/** The delimiter that splits the first lines into the most columns, consistently. */
function detectDelimiter(text: string): string {
  const sample = text.split('\n', 30).join('\n');
  let best = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const widths = parseCsv(sample, d).map((r) => r.cells.length);
    const width = widths[0] ?? 1;
    if (width < 2) continue;
    const score = (widths.filter((w) => w === width).length / widths.length) * width;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export function readTable(raw: string): Table | null {
  let text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // Excel writes "sep=;" as a first line to say which delimiter follows.
  const hint = /^sep=(.)\n/i.exec(text);
  if (hint) text = `\n${text.slice(hint[0].length)}`;
  const [head, ...rows] = parseCsv(text, hint?.[1] ?? detectDelimiter(text));
  if (!head || head.cells.length < 2) return null;
  // Some platforms repeat a header: "Time, Price, … Time, Price" for the entry and the exit.
  const seen = new Map<string, number>();
  const headers = head.cells.map((cell, i) => {
    const name = cell.trim() || `Column ${i + 1}`;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n === 1 ? name : `${name} (${n})`;
  });
  return { headers, rows };
}

// ── Numbers ─────────────────────────────────────────────────────────────────

export type Decimal = '.' | ',';

export function parseNumber(text: string, decimal: Decimal): number | null {
  let s = text.trim();
  if (!s) return null;
  const bracketed = /^\(.*\)$/.test(s);
  s = s
    .replace(/[\u2212\u2013]/g, '-')
    .replace(/[\s\u00A0'’()]/g, '')
    .replace(/^([+-]?)[^\d.,+-]+/, '$1')
    .replace(/[^\d.,]+$/, '');
  s = decimal === '.' ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return bracketed ? -Number(s) : Number(s);
}

/** Looks for a number that can only be read one way: `1.234,5`, `0,25` or `1,234.5`. */
export function detectDecimal(values: readonly string[]): Decimal {
  let dot = 0;
  let comma = 0;
  for (const v of values) {
    const s = v.replace(/[^\d.,]/g, '');
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) {
      if (lastDot > lastComma) dot++;
      else comma++;
    } else if (lastComma >= 0) {
      if (s.indexOf(',') !== lastComma) dot++;
      else if (s.length - lastComma !== 4 || /^0?,/.test(s)) comma++;
    } else if (lastDot >= 0) {
      if (s.indexOf('.') !== lastDot) comma++;
      else if (s.length - lastDot !== 4 || /^0?\./.test(s)) dot++;
    }
  }
  return comma > dot ? ',' : '.';
}

// ── Dates ───────────────────────────────────────────────────────────────────

export type DateOrder = 'dmy' | 'mdy';

const YEAR_FIRST = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T\s]+(.*))?$/;
const YEAR_LAST = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})(?:,?\s+(.*))?$/;
const TIME =
  /^(\d{1,2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?\s*([ap]m)?\s*(?:Z|UTC|GMT|[+-]\d{2}:?\d{2})?$/i;
const two = (n: number) => String(n).padStart(2, '0');

/** Reads a date the way it is written: a time zone at the end is dropped, not converted. */
export function parseDate(text: string, order: DateOrder): string | null {
  const s = text.trim();
  let y: number, m: number, d: number;
  let time: string | undefined;
  const iso = YEAR_FIRST.exec(s);
  const local = iso ? null : YEAR_LAST.exec(s);
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    time = iso[4];
  } else if (local) {
    const [a, b] = [Number(local[1]), Number(local[2])];
    [d, m] = order === 'dmy' ? [a, b] : [b, a];
    y = Number(local[3]) + (local[3].length === 2 ? 2000 : 0);
    time = local[4];
  } else return null;

  let h = 0;
  let min = 0;
  if (time?.trim()) {
    const t = TIME.exec(time.trim());
    if (!t) return null;
    h = Number(t[1]);
    min = Number(t[2]);
    if (t[3]) {
      if (h < 1 || h > 12) return null;
      h = (h % 12) + (t[3].toLowerCase() === 'pm' ? 12 : 0);
    }
  }
  if (h > 23 || min > 59) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${two(m)}-${two(d)}T${two(h)}:${two(min)}`;
}

/** `certain` is false when every date could be read both ways, such as 03/04/2026. */
export function detectDateOrder(values: readonly string[]): { order: DateOrder; certain: boolean } {
  let dotted = false;
  let any = false;
  for (const v of values) {
    const m = YEAR_LAST.exec(v.trim());
    if (!m) continue;
    any = true;
    if (Number(m[1]) > 12) return { order: 'dmy', certain: true };
    if (Number(m[2]) > 12) return { order: 'mdy', certain: true };
    dotted ||= v.includes('.');
  }
  if (!any || dotted) return { order: 'dmy', certain: true };
  return { order: 'mdy', certain: false };
}

// ── Export ──────────────────────────────────────────────────────────────────

/** A note that starts with "=" would run as a formula in Excel. A leading apostrophe stops that. */
const safeText = (s: string) => (/^[=+\-@\t]/.test(s) ? `'${s}` : s);
export const unsafeText = (s: string) => (/^'[=+\-@\t]/.test(s) ? s.slice(1) : s);

const quote = (s: string) => (/[",\n\r;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

export function toCsv(trades: readonly Trade[]): string {
  const head = 'Symbol,Side,Quantity,Entry,Exit,Stop,Fees,Point value,Opened,Closed,Tags,Note';
  const lines = trades.map((t) =>
    [
      safeText(t.symbol),
      t.side,
      t.qty,
      t.entry,
      t.exit ?? '',
      t.stop ?? '',
      t.fees,
      t.pointValue,
      t.openedAt.replace('T', ' '),
      t.closedAt?.replace('T', ' ') ?? '',
      safeText(t.tags.join('; ')),
      safeText(t.note),
    ]
      .map((v) => quote(String(v)))
      .join(','),
  );
  return [head, ...lines].join('\r\n') + '\r\n';
}
