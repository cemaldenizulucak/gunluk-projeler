import { EXAMPLES } from '../data/examples';
import { flowOf, node } from '../test/flow';
import type { Flow } from './graph';
import { createRunner } from './runner';

const setParam = (flow: Flow, id: string, params: Record<string, string | number>): Flow => ({ ...flow, nodes: flow.nodes.map((item) => (item.id === id ? { ...item, params: { ...item.params, ...params } } : item)) });

describe('runner', () => {
  const flow = flowOf(
    [node('a', 'number', { value: 2 }), node('b', 'number', { value: 3 }), node('sum', 'math'), node('double', 'math', { op: '*' }), node('other', 'sentence')],
    'a > sum.a', 'b > sum.b', 'sum > double.a', 'b > double.b', 'a > other.a',
  );

  it('calculates only what depends on a change', () => {
    const run = createRunner();
    expect(run(flow).calculated).toBe(5);
    expect(run(flow).calculated).toBe(0);
    const { calculated, results } = run(setParam(flow, 'b', { value: 10 }));
    expect(calculated).toBe(3); // b, sum and double, but not a and other
    expect(results.get('double')).toEqual({ status: 'ok', outputs: { out: { type: 'number', number: 120 } } });
  });

  it('keeps results identical when nodes only move', () => {
    const run = createRunner();
    const before = run(flow).results;
    const after = run({ ...flow, nodes: flow.nodes.map((item) => ({ ...item, x: 50 })) }).results;
    for (const [id, result] of before) expect(after.get(id)).toBe(result);
  });

  it('shows an error at its source, and later nodes wait for it', () => {
    const run = createRunner();
    const broken = flowOf([node('d', 'sample'), node('f', 'formula', { formula: '1 +' }), node('v', 'preview'), node('lone', 'preview')], 'd > f', 'f > v');
    const { results } = run(broken);
    expect(results.get('f')).toEqual({ status: 'error', message: 'The formula ends too early' });
    expect(results.get('v')).toEqual({ status: 'waiting', message: 'Waiting for “Add column”' });
    expect(results.get('lone')).toEqual({ status: 'waiting', message: 'Connect “Table”' });
    expect(run(broken).results.get('v')).toBe(results.get('v'));
    expect(run(setParam(broken, 'f', { formula: '1 + 1' })).results.get('v')?.status).toBe('ok');
  });
});

describe('examples', () => {
  it.each(EXAMPLES.map((example) => [example.title, example] as const))('%s runs without problems', (_, example) => {
    for (const result of createRunner()(example.flow()).results.values()) expect(result.status).toBe('ok');
  });

  it('rainy days do sell less in the sample data', () => {
    const chart = createRunner()(EXAMPLES[0]!.flow()).results.get('chart');
    const table = chart?.status === 'ok' && chart.outputs.out?.type === 'table' ? chart.outputs.out.table : null;
    const sold = Object.fromEntries(table?.rows ?? []) as Record<string, number>;
    expect(sold.wet).toBeLessThan(sold.dry!);
  });
});
