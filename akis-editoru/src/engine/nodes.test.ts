import { flowOf, node } from '../test/flow';
import { aggregate, suggestColumn, type NodeType, type Params } from './nodes';
import { createRunner } from './runner';
import type { Table, Value } from './values';

const SALES = 'product,shop,qty\nbread,A,2\ncake,B,1\nbread,B,5\ntea,A,';
const PRICES = 'name,price\nbread,3\ncake,20\ncake,25';

function run(type: NodeType, params: Params, extra: { csv?: string; other?: string; number?: [string, number]; text?: [string, string] } = {}, port = 'out'): Value {
  const nodes = [node('data', 'csv', { text: extra.csv ?? SALES }), node('it', type, params)];
  const wires = ['data > it'];
  if (extra.other) {
    nodes.push(node('second', 'csv', { text: extra.other }));
    wires.push('second > it.other');
  }
  if (extra.number) {
    nodes.push(node('number', 'number', { value: extra.number[1] }));
    wires.push(`number > it.${extra.number[0]}`);
  }
  if (extra.text) {
    nodes.push(node('text', 'text', { text: extra.text[1] }));
    wires.push(`text > it.${extra.text[0]}`);
  }
  const result = createRunner()(flowOf(nodes, ...wires)).results.get('it')!;
  if (result.status !== 'ok') throw new Error(result.message);
  return result.outputs[port]!;
}
const rows = (value: Value): Table['rows'] => (value.type === 'table' ? value.table.rows : []);

describe('filter', () => {
  it('splits rows into matching and other', () => {
    const params = { column: 'product', op: '=', value: 'BREAD' };
    expect(rows(run('filter', params))).toHaveLength(2);
    expect(rows(run('filter', params, {}, 'rest'))).toEqual([['cake', 'B', 1], ['tea', 'A', null]]);
  });
  it('compares numbers and never matches empty cells', () => {
    expect(rows(run('filter', { column: 'qty', op: '<', value: '3' })).map((row) => row[2])).toEqual([2, 1]);
  });
  it('prefers a wired value', () => {
    expect(rows(run('filter', { column: 'qty', op: '>=', value: '0' }, { number: ['value', 5] }))).toEqual([['bread', 'B', 5]]);
    expect(rows(run('filter', { column: 'product', op: 'contains', value: 'zzz' }, { text: ['value', 'EA'] }))).toHaveLength(3);
  });
});

describe('table nodes', () => {
  it('adds a calculated column, with a wired number as x', () => {
    const value = run('formula', { name: 'qty', formula: 'qty * x' }, { number: ['x', 10] });
    expect(value.type === 'table' && value.table.columns).toEqual(['product', 'shop', 'qty', 'qty 2']);
    expect(rows(value).map((row) => row[3])).toEqual([20, 10, 50, null]);
  });
  it('groups in order of appearance', () => {
    expect(rows(run('group', { by: 'product', kind: 'sum', of: 'qty' }))).toEqual([['bread', 7], ['cake', 1], ['tea', 0]]);
    expect(rows(run('group', { by: 'shop', kind: 'count', of: '' }))).toEqual([['A', 2], ['B', 2]]);
    expect(rows(run('group', { by: 'product', kind: 'average', of: 'qty' }))).toEqual([['bread', 3.5], ['cake', 1], ['tea', null]]);
  });
  it('sorts with empty cells last in both directions, and limits', () => {
    expect(rows(run('sort', { column: 'qty', direction: 'down' })).map((row) => row[2])).toEqual([5, 2, 1, null]);
    expect(rows(run('sort', { column: 'qty', direction: 'up' })).map((row) => row[2])).toEqual([1, 2, 5, null]);
    expect(rows(run('sort', { column: 'qty', limit: 3 }, { number: ['limit', 1] }))).toHaveLength(1);
    expect(rows(run('sort', { column: 'qty' }, { number: ['limit', 0] }))).toHaveLength(0);
  });
  it('joins every match, and keeps or drops rows without one', () => {
    const params = { left: 'product', right: 'name' };
    expect(rows(run('join', { ...params, missing: 'keep' }, { other: PRICES }))).toEqual([
      ['bread', 'A', 2, 3],
      ['cake', 'B', 1, 20],
      ['cake', 'B', 1, 25],
      ['bread', 'B', 5, 3],
      ['tea', 'A', null, null],
    ]);
    expect(rows(run('join', { ...params, missing: 'drop' }, { other: PRICES }))).toHaveLength(4);
  });
  it('explains a missing or unsuitable column', () => {
    expect(() => run('group', { by: 'nope' })).toThrow('No column “nope”');
    expect(() => run('group', {})).toThrow('Pick a column');
    expect(() => run('chart', { x: 'shop', y: 'product' })).toThrow('not a number column');
  });
});

describe('number and text nodes', () => {
  const calculate = (op: string, a: number, b: number) =>
    createRunner()(flowOf([node('a', 'number', { value: a }), node('b', 'number', { value: b }), node('m', 'math', { op })], 'a > m.a', 'b > m.b')).results.get('m');
  it('calculates, and refuses to divide by zero', () => {
    expect(calculate('%', 1, 4)).toEqual({ status: 'ok', outputs: { out: { type: 'number', number: 25 } } });
    expect(calculate('/', 1, 0)).toEqual({ status: 'error', message: 'Cannot divide by zero' });
  });
  it('fills a sentence', () => {
    const { results } = createRunner()(flowOf([node('a', 'number', { value: 1234.5 }), node('s', 'sentence', { text: '{a} and {b} {c}' })], 'a > s.a'));
    expect(results.get('s')).toEqual({ status: 'ok', outputs: { out: { type: 'text', text: '1,234.5 and … {c}' } } });
  });
  it('aggregates without numbers', () => {
    expect(aggregate('sum', [null, 'a'])).toBe(0);
    expect(aggregate('max', [null])).toBeNull();
  });
});

it('suggests a fitting first column', () => {
  const table: Table = { columns: ['id', 'name', 'price'], rows: [[1, 'a', 2]] };
  expect([suggestColumn(table, 'text'), suggestColumn(table, 'number'), suggestColumn(table, 'last')]).toEqual(['name', 'id', 'price']);
});
