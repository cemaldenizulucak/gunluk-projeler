import { SAMPLES } from '../data/samples';
import { parseCsv } from './csv';
import { compileFormula, parseFormula } from './formula';
import { cellKey, columnIndex, compareCells, FlowError, formatCell, isNumericColumn, uniqueName, type Cell, type PortType, type Table, type Value } from './values';

export type Param = string | number;
export type Params = Record<string, Param>;

export interface Port {
  id: string;
  label: string;
  type: PortType;
  optional?: boolean;
}

export type Field = { id: string; label: string; hint?: string } & (
  | { kind: 'number'; step?: number }
  | { kind: 'text' | 'formula' | 'csv' }
  | { kind: 'select'; options: [value: string, label: string][] }
  /** A column of the table on input `of`. `prefer` guides the automatic first choice. */
  | { kind: 'column'; of: string; prefer: 'number' | 'text' | 'last'; when?: (params: Params) => boolean }
);

export interface RunInput {
  params: Params;
  table: (port: string) => Table;
  number: (port: string) => number;
  /** Undefined when nothing is connected to an optional input. */
  value: (port: string) => Value | undefined;
}

export type NodeGroup = 'Input' | 'Table' | 'Number and text' | 'Show';

export interface NodeDef {
  title: string;
  group: NodeGroup;
  about: string;
  inputs: Port[];
  outputs: Port[];
  fields: Field[];
  defaults: Params;
  /** Height reserved for a picture of the result, and the node width that goes with it. */
  view?: { kind: 'table' | 'chart' | 'number' | 'slider' | 'text'; height: number; width?: number };
  /** One line on the card that says what the node does. */
  summary: (params: Params) => string;
  run: (input: RunInput) => Record<string, Value>;
}

const text = (params: Params, id: string) => String(params[id] ?? '');
const tableOut = (table: Table): Record<string, Value> => ({ out: { type: 'table', table } });
const numberOut = (number: number): Record<string, Value> => {
  if (!Number.isFinite(number)) throw new FlowError('The result is not a number');
  return { out: { type: 'number', number } };
};
const TABLE_IN: Port = { id: 'in', label: 'Table', type: 'table' };
const TABLE_OUT: Port = { id: 'out', label: 'Table', type: 'table' };
const NUMBER_OUT: Port = { id: 'out', label: 'Number', type: 'number' };
const orBlank = (value: string) => value || '…';

const AGGREGATES: [string, string][] = [
  ['sum', 'Sum'],
  ['average', 'Average'],
  ['count', 'Count rows'],
  ['min', 'Lowest'],
  ['max', 'Highest'],
];

export function aggregate(kind: string, cells: readonly Cell[]): number | null {
  if (kind === 'count') return cells.length;
  let sum = 0;
  let count = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const cell of cells) {
    if (typeof cell !== 'number') continue;
    sum += cell;
    count++;
    if (cell < min) min = cell;
    if (cell > max) max = cell;
  }
  if (count === 0) return kind === 'sum' ? 0 : null;
  return kind === 'sum' ? sum : kind === 'average' ? sum / count : kind === 'min' ? min : max;
}

const FILTER_OPS: [string, string][] = [
  ['=', 'is'],
  ['<>', 'is not'],
  ['>', 'is more than'],
  ['>=', 'is at least'],
  ['<', 'is less than'],
  ['<=', 'is at most'],
  ['contains', 'contains'],
];

function matcher(op: string, wanted: Cell): (cell: Cell) => boolean {
  if (op === 'contains') {
    const needle = formatPlain(wanted).toLowerCase();
    return (cell) => formatPlain(cell).toLowerCase().includes(needle);
  }
  if (op === '=' || op === '<>') {
    const target = formatPlain(wanted).toLowerCase();
    return (cell) => (formatPlain(cell).toLowerCase() === target) === (op === '=');
  }
  return (cell) => {
    if (cell === null || typeof cell !== typeof wanted) return false;
    const order = compareCells(cell, wanted);
    return op === '>' ? order > 0 : op === '>=' ? order >= 0 : op === '<' ? order < 0 : order <= 0;
  };
}

const formatPlain = (cell: Cell) => (typeof cell === 'number' ? String(cell) : formatCell(cell));
const literal = (raw: string): Cell => (raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw);
const valueCell = (value: Value): Cell => (value.type === 'number' ? value.number : value.type === 'text' ? value.text : null);

export const NODE_DEFS = {
  sample: {
    title: 'Sample data',
    group: 'Input',
    about: 'A ready table to try things with',
    inputs: [],
    outputs: [TABLE_OUT],
    fields: [{ id: 'set', label: 'Data', kind: 'select', options: Object.entries(SAMPLES).map(([id, sample]) => [id, sample.label]) }],
    defaults: { set: 'sales' },
    summary: (params) => SAMPLES[text(params, 'set')]?.label ?? '…',
    run: ({ params }) => {
      const sample = SAMPLES[text(params, 'set')];
      if (!sample) throw new FlowError('Pick a data set');
      return tableOut(sample.table);
    },
  },
  csv: {
    title: 'CSV data',
    group: 'Input',
    about: 'Your own table, pasted or from a file',
    inputs: [],
    outputs: [TABLE_OUT],
    fields: [{ id: 'text', label: 'CSV text', kind: 'csv', hint: 'The first line holds the column names. The data stays in this browser.' }],
    defaults: { text: 'city,visitors\nIzmir,120\nLisbon,95\nPorto,60' },
    summary: (params) => `Columns: ${orBlank(text(params, 'text').split('\n', 1)[0]!.trim())}`,
    run: ({ params }) => tableOut(parseCsv(text(params, 'text'))),
  },
  number: {
    title: 'Number',
    group: 'Input',
    about: 'A value you can slide',
    inputs: [],
    outputs: [NUMBER_OUT],
    fields: [
      { id: 'value', label: 'Value', kind: 'number' },
      { id: 'min', label: 'Slider from', kind: 'number' },
      { id: 'max', label: 'Slider to', kind: 'number' },
      { id: 'step', label: 'Step', kind: 'number', step: 0.1 },
    ],
    defaults: { value: 10, min: 0, max: 100, step: 1 },
    view: { kind: 'slider', height: 34 },
    summary: () => '',
    run: ({ params }) => numberOut(Number(params.value)),
  },
  text: {
    title: 'Text',
    group: 'Input',
    about: 'A word or a sentence',
    inputs: [],
    outputs: [{ id: 'out', label: 'Text', type: 'text' }],
    fields: [{ id: 'text', label: 'Text', kind: 'text' }],
    defaults: { text: 'bread' },
    summary: () => '',
    run: ({ params }) => ({ out: { type: 'text', text: text(params, 'text') } }),
  },
  filter: {
    title: 'Filter rows',
    group: 'Table',
    about: 'Splits rows into matching and other',
    inputs: [TABLE_IN, { id: 'value', label: 'Value', type: 'text', optional: true }],
    outputs: [
      { id: 'out', label: 'Matching', type: 'table' },
      { id: 'rest', label: 'Other', type: 'table' },
    ],
    fields: [
      { id: 'column', label: 'Column', kind: 'column', of: 'in', prefer: 'text' },
      { id: 'op', label: 'Test', kind: 'select', options: FILTER_OPS },
      { id: 'value', label: 'Value', kind: 'text', hint: 'A wire on the Value input replaces this.' },
    ],
    defaults: { column: '', op: '=', value: '' },
    summary: (params) => `${orBlank(text(params, 'column'))} ${FILTER_OPS.find(([op]) => op === params.op)?.[1]} ${orBlank(text(params, 'value'))}`,
    run: ({ params, table, value }) => {
      const input = table('in');
      const index = columnIndex(input, text(params, 'column'));
      const wired = value('value');
      const matches = matcher(text(params, 'op'), wired ? valueCell(wired) : literal(text(params, 'value')));
      const out: Cell[][] = [];
      const rest: Cell[][] = [];
      for (const row of input.rows) (matches(row[index] ?? null) ? out : rest).push(row);
      return { ...tableOut({ columns: input.columns, rows: out }), rest: { type: 'table', table: { columns: input.columns, rows: rest } } };
    },
  },
  formula: {
    title: 'Add column',
    group: 'Table',
    about: 'Calculates a new column with a formula',
    inputs: [TABLE_IN, { id: 'x', label: 'x', type: 'number', optional: true }],
    outputs: [TABLE_OUT],
    fields: [
      { id: 'name', label: 'New column', kind: 'text' },
      { id: 'formula', label: 'Formula', kind: 'formula', hint: 'Use column names, + - * / %, if(), round(), month() and more. Put names with spaces in [brackets]. A number wired to input x is available as x.' },
    ],
    defaults: { name: 'result', formula: '' },
    summary: (params) => `${orBlank(text(params, 'name'))} = ${orBlank(text(params, 'formula'))}`,
    run: ({ params, table, value }) => {
      const input = table('in');
      const x = value('x');
      const wired = x !== undefined;
      // The wired number travels as one extra cell at the end of each row, and is called x.
      const calculate = compileFormula(parseFormula(text(params, 'formula')), wired ? [...input.columns, 'x'] : input.columns);
      const extra = wired ? valueCell(x) : null;
      const name = uniqueName(text(params, 'name').trim() || 'result', input.columns);
      return tableOut({
        columns: [...input.columns, name],
        rows: input.rows.map((row) => [...row, calculate(wired ? [...row, extra] : row)]),
      });
    },
  },
  group: {
    title: 'Group',
    group: 'Table',
    about: 'One row per value, with a total',
    inputs: [TABLE_IN],
    outputs: [TABLE_OUT],
    fields: [
      { id: 'by', label: 'One row for each', kind: 'column', of: 'in', prefer: 'text' },
      { id: 'kind', label: 'Calculate', kind: 'select', options: AGGREGATES },
      { id: 'of', label: 'Of column', kind: 'column', of: 'in', prefer: 'last', when: (params) => params.kind !== 'count' },
    ],
    defaults: { by: '', kind: 'sum', of: '' },
    summary: (params) => `${params.kind === 'count' ? 'count' : `${text(params, 'kind')} of ${orBlank(text(params, 'of'))}`} by ${orBlank(text(params, 'by'))}`,
    run: ({ params, table }) => {
      const input = table('in');
      const by = columnIndex(input, text(params, 'by'));
      const kind = text(params, 'kind');
      const of = kind === 'count' ? by : columnIndex(input, text(params, 'of'));
      const groups = new Map<string, { key: Cell; cells: Cell[] }>();
      for (const row of input.rows) {
        const key = row[by] ?? null;
        const id = cellKey(key);
        let group = groups.get(id);
        if (!group) groups.set(id, (group = { key, cells: [] }));
        group.cells.push(row[of] ?? null);
      }
      const keyName = input.columns[by]!;
      const name = kind === 'count' ? 'count' : input.columns[of]!;
      return tableOut({ columns: [keyName, uniqueName(name, [keyName])], rows: [...groups.values()].map((group) => [group.key, aggregate(kind, group.cells)]) });
    },
  },
  sort: {
    title: 'Sort and limit',
    group: 'Table',
    about: 'Orders rows and can keep the first few',
    inputs: [TABLE_IN, { id: 'limit', label: 'Limit', type: 'number', optional: true }],
    outputs: [TABLE_OUT],
    fields: [
      { id: 'column', label: 'Sort by', kind: 'column', of: 'in', prefer: 'last' },
      { id: 'direction', label: 'Order', kind: 'select', options: [['down', 'Largest first'], ['up', 'Smallest first']] },
      { id: 'limit', label: 'Rows to keep', kind: 'number', hint: '0 keeps all rows. A wire on the Limit input replaces this.' },
    ],
    defaults: { column: '', direction: 'down', limit: 0 },
    summary: (params) => `by ${orBlank(text(params, 'column'))}, ${params.direction === 'up' ? 'smallest' : 'largest'} first${Number(params.limit) > 0 ? `, ${params.limit} rows` : ''}`,
    run: ({ params, table, value }) => {
      const input = table('in');
      const index = columnIndex(input, text(params, 'column'));
      const direction = params.direction === 'up' ? 1 : -1;
      const wired = value('limit');
      const limit = Math.floor(wired?.type === 'number' ? wired.number : Number(params.limit));
      const rows = input.rows.toSorted((a, b) => compareCells(a[index] ?? null, b[index] ?? null, direction));
      return tableOut({ columns: input.columns, rows: wired || limit > 0 ? rows.slice(0, Math.max(0, limit)) : rows });
    },
  },
  join: {
    title: 'Join',
    group: 'Table',
    about: 'Adds matching columns from a second table',
    inputs: [
      { id: 'in', label: 'Table', type: 'table' },
      { id: 'other', label: 'Look up in', type: 'table' },
    ],
    outputs: [TABLE_OUT],
    fields: [
      { id: 'left', label: 'Match column', kind: 'column', of: 'in', prefer: 'text' },
      { id: 'right', label: 'With column', kind: 'column', of: 'other', prefer: 'text' },
      { id: 'missing', label: 'Rows without a match', kind: 'select', options: [['keep', 'Keep, with empty cells'], ['drop', 'Leave out']] },
    ],
    defaults: { left: '', right: '', missing: 'keep' },
    summary: (params) => (params.left === params.right ? `on ${orBlank(text(params, 'left'))}` : `${orBlank(text(params, 'left'))} = ${orBlank(text(params, 'right'))}`),
    run: ({ params, table }) => {
      const left = table('in');
      const right = table('other');
      const leftKey = columnIndex(left, text(params, 'left'));
      const rightKey = columnIndex(right, text(params, 'right'));
      const lookup = new Map<string, Cell[][]>();
      const withoutKey = (row: readonly Cell[]) => row.filter((_, index) => index !== rightKey);
      for (const row of right.rows) {
        const key = row[rightKey] ?? null;
        if (key === null) continue;
        const matches = lookup.get(cellKey(key));
        if (matches) matches.push(withoutKey(row));
        else lookup.set(cellKey(key), [withoutKey(row)]);
      }
      const columns = [...left.columns];
      for (const name of right.columns.filter((_, index) => index !== rightKey)) columns.push(uniqueName(name, columns));
      const blank: Cell[] = Array<Cell>(right.columns.length - 1).fill(null);
      const rows: Cell[][] = [];
      for (const row of left.rows) {
        const matches = lookup.get(cellKey(row[leftKey] ?? null)) ?? (params.missing === 'keep' ? [blank] : []);
        for (const match of matches) {
          rows.push([...row, ...match]);
          if (rows.length > 200_000) throw new FlowError('The join makes more than 200,000 rows');
        }
      }
      return tableOut({ columns, rows });
    },
  },
  total: {
    title: 'Total',
    group: 'Number and text',
    about: 'Turns one column into one number',
    inputs: [TABLE_IN],
    outputs: [NUMBER_OUT],
    fields: [
      { id: 'kind', label: 'Calculate', kind: 'select', options: AGGREGATES },
      { id: 'of', label: 'Of column', kind: 'column', of: 'in', prefer: 'last', when: (params) => params.kind !== 'count' },
    ],
    defaults: { kind: 'sum', of: '' },
    summary: (params) => (params.kind === 'count' ? 'count of rows' : `${text(params, 'kind')} of ${orBlank(text(params, 'of'))}`),
    run: ({ params, table }) => {
      const input = table('in');
      const kind = text(params, 'kind');
      const index = kind === 'count' ? 0 : columnIndex(input, text(params, 'of'));
      const result = aggregate(kind, input.rows.map((row) => row[index] ?? null));
      if (result === null) throw new FlowError('The column has no numbers');
      return numberOut(result);
    },
  },
  math: {
    title: 'Math',
    group: 'Number and text',
    about: 'Calculates with two numbers',
    inputs: [
      { id: 'a', label: 'a', type: 'number' },
      { id: 'b', label: 'b', type: 'number' },
    ],
    outputs: [NUMBER_OUT],
    fields: [{ id: 'op', label: 'Calculate', kind: 'select', options: [['+', 'a + b'], ['-', 'a − b'], ['*', 'a × b'], ['/', 'a ÷ b'], ['%', 'a as % of b']] }],
    defaults: { op: '+' },
    summary: (params) => ({ '+': 'a + b', '-': 'a − b', '*': 'a × b', '/': 'a ÷ b', '%': 'a as % of b' })[text(params, 'op')] ?? '…',
    run: ({ params, number }) => {
      const a = number('a');
      const b = number('b');
      if ((params.op === '/' || params.op === '%') && b === 0) throw new FlowError('Cannot divide by zero');
      return numberOut(params.op === '+' ? a + b : params.op === '-' ? a - b : params.op === '*' ? a * b : params.op === '/' ? a / b : (a / b) * 100);
    },
  },
  sentence: {
    title: 'Sentence',
    group: 'Number and text',
    about: 'Puts values into a text',
    inputs: [
      { id: 'a', label: 'a', type: 'text' },
      { id: 'b', label: 'b', type: 'text', optional: true },
    ],
    outputs: [{ id: 'out', label: 'Text', type: 'text' }],
    fields: [{ id: 'text', label: 'Text', kind: 'text', hint: 'Write {a} and {b} where the values go.' }],
    defaults: { text: 'The answer is {a}' },
    view: { kind: 'text', height: 58, width: 248 },
    summary: () => '',
    run: ({ params, value }) => {
      const fill = (_: string, port: string) => {
        const input = value(port.toLowerCase());
        return input ? formatCell(valueCell(input)) : '…';
      };
      return { out: { type: 'text', text: text(params, 'text').replace(/\{([ab])\}/gi, fill) } };
    },
  },
  preview: {
    title: 'Table view',
    group: 'Show',
    about: 'Shows the first rows',
    inputs: [TABLE_IN],
    outputs: [],
    fields: [],
    defaults: {},
    view: { kind: 'table', height: 152, width: 336 },
    summary: () => '',
    run: ({ table }) => tableOut(table('in')),
  },
  chart: {
    title: 'Chart',
    group: 'Show',
    about: 'Bars or a line',
    inputs: [TABLE_IN],
    outputs: [],
    fields: [
      { id: 'kind', label: 'Chart', kind: 'select', options: [['bar', 'Bars'], ['line', 'Line']] },
      { id: 'x', label: 'Labels', kind: 'column', of: 'in', prefer: 'text' },
      { id: 'y', label: 'Values', kind: 'column', of: 'in', prefer: 'last' },
    ],
    defaults: { kind: 'bar', x: '', y: '' },
    view: { kind: 'chart', height: 176, width: 336 },
    summary: (params) => `${orBlank(text(params, 'y'))} by ${orBlank(text(params, 'x'))}`,
    run: ({ params, table }) => {
      const input = table('in');
      const x = columnIndex(input, text(params, 'x'));
      const y = columnIndex(input, text(params, 'y'));
      if (input.rows.length > 0 && !isNumericColumn(input, y)) throw new FlowError(`“${input.columns[y]}” is not a number column`);
      return tableOut({ columns: [input.columns[x]!, input.columns[y]!], rows: input.rows.map((row) => [row[x] ?? null, row[y] ?? null]) });
    },
  },
  figure: {
    title: 'Big number',
    group: 'Show',
    about: 'Shows one number large',
    inputs: [{ id: 'in', label: 'Number', type: 'number' }],
    outputs: [],
    fields: [
      { id: 'prefix', label: 'Before', kind: 'text' },
      { id: 'suffix', label: 'After', kind: 'text' },
    ],
    defaults: { prefix: '', suffix: '' },
    view: { kind: 'number', height: 56 },
    summary: () => '',
    run: ({ number }) => numberOut(number('in')),
  },
} satisfies Record<string, NodeDef>;

export type NodeType = keyof typeof NODE_DEFS;
export const NODE_TYPES = Object.keys(NODE_DEFS) as NodeType[];
export const GROUPS: NodeGroup[] = ['Input', 'Table', 'Number and text', 'Show'];

export const defOf = (type: NodeType): NodeDef => NODE_DEFS[type];
export const isNodeType = (value: unknown): value is NodeType => typeof value === 'string' && Object.hasOwn(NODE_DEFS, value);

/** First choice for an empty column setting, so that a new wire gives a result at once. */
export function suggestColumn(table: Table, prefer: 'number' | 'text' | 'last'): string {
  const numeric = table.columns.map((_, index) => isNumericColumn(table, index));
  const index = prefer === 'text' ? numeric.indexOf(false) : prefer === 'number' ? numeric.indexOf(true) : numeric.lastIndexOf(true);
  return table.columns[Math.max(index, 0)] ?? '';
}
