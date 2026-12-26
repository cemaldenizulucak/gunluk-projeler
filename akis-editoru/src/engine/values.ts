export type Cell = number | string | boolean | null;

export interface Table {
  columns: string[];
  rows: Cell[][];
}

export type PortType = 'table' | 'number' | 'text';
export type Value = { type: 'table'; table: Table } | { type: 'number'; number: number } | { type: 'text'; text: string };

/** A problem the person can fix. The message is shown on the node. */
export class FlowError extends Error {}

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const smallFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
const compactFormat = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });

export function formatNumber(value: number): string {
  if (value !== 0 && Math.abs(value) < 0.1) return smallFormat.format(value);
  return numberFormat.format(value);
}

export const formatCompact = (value: number): string => (Math.abs(value) < 1000 ? formatNumber(value) : compactFormat.format(value));

export function formatCell(cell: Cell): string {
  if (cell === null) return '';
  if (typeof cell === 'number') return formatNumber(cell);
  if (typeof cell === 'boolean') return cell ? 'yes' : 'no';
  return cell;
}

export function describeValue(value: Value): string {
  if (value.type === 'number') return formatNumber(value.number);
  if (value.type === 'text') return value.text === '' ? 'Empty text' : `“${value.text}”`;
  const { rows, columns } = value.table;
  return `${rows.length.toLocaleString('en-US')} ${rows.length === 1 ? 'row' : 'rows'}, ${columns.length} ${columns.length === 1 ? 'column' : 'columns'}`;
}

/** Position of a column. Unknown names fail with the names that do exist. */
export function columnIndex(table: Table, name: string): number {
  if (name === '') throw new FlowError('Pick a column');
  const index = table.columns.indexOf(name);
  if (index < 0) throw new FlowError(`No column “${name}” in the input`);
  return index;
}

/** A column counts as numeric when it has numbers and nothing else except empty cells. */
export function isNumericColumn(table: Table, index: number): boolean {
  let numbers = 0;
  for (const row of table.rows) {
    const cell = row[index] ?? null;
    if (typeof cell === 'number') numbers++;
    else if (cell !== null) return false;
  }
  return numbers > 0;
}

/** Order for sorting: numbers, then text, then yes/no, with empty cells always last. */
export function compareCells(a: Cell, b: Cell, direction: 1 | -1 = 1): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
  if (typeof a === typeof b) return String(a).localeCompare(String(b), 'en', { numeric: true }) * direction;
  const rank = (cell: Cell) => (typeof cell === 'number' ? 0 : typeof cell === 'string' ? 1 : 2);
  return (rank(a) - rank(b)) * direction;
}

/** Key that keeps the number 1 and the text "1" apart. */
export const cellKey = (cell: Cell): string => `${typeof cell}:${String(cell)}`;

/** Adds a suffix until the name is free, so no two columns share a name. */
export function uniqueName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}
