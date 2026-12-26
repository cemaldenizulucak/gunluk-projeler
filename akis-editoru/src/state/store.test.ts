import type { Flow } from '../engine/graph';
import { flowOf, node } from '../test/flow';
import { createFlowStore } from './store';

const start = (flow: Flow = flowOf([node('d', 'sample'), node('g', 'group', {}, { x: 400, y: 0 }), node('c', 'chart', {}, { x: 800, y: 0 })])) => {
  const store = createFlowStore(flow);
  return { store, get: store.getState };
};
const wire = (source: string, target: string, targetPort = 'in') => ({ source, sourcePort: 'out', target, targetPort });

describe('store', () => {
  it('fills empty columns when a wire is connected, as one undo step', () => {
    const { get } = start();
    expect(get().connect(wire('d', 'g'))).toBe(true);
    expect(get().flow.nodes[1]!.params).toMatchObject({ by: 'date', of: 'qty' });
    expect(get().results.get('g')?.status).toBe('ok');
    get().undo();
    expect(get().flow.edges).toHaveLength(0);
    expect(get().flow.nodes[1]!.params.by).toBe('');
    expect(get().results.get('g')?.status).toBe('waiting');
    get().redo();
    expect(get().results.get('g')?.status).toBe('ok');
  });

  it('refuses a wrong wire with a message and changes nothing', () => {
    const { get } = start();
    const before = get().flow;
    get().connect(wire('d', 'g'));
    expect(get().connect(wire('g', 'g'))).toBe(false);
    expect(get().message).toBe('A node cannot feed itself');
    get().undo();
    expect(get().flow).toBe(before);
  });

  it('does not add an undo step for a wire that is already there', () => {
    const { get } = start();
    get().connect(wire('d', 'g'));
    get().connect(wire('d', 'g'));
    expect(get().past).toHaveLength(1);
  });

  it('moves a wire to another input in one step', () => {
    const { get } = start();
    get().connect(wire('d', 'g'));
    get().reconnect(get().flow.edges[0]!.id, wire('d', 'c'));
    expect(get().flow.edges).toMatchObject([{ target: 'c' }]);
    get().undo();
    expect(get().flow.edges).toMatchObject([{ target: 'g' }]);
  });

  it('merges one drag or one field into one undo step', () => {
    const { get } = start();
    for (const x of [8, 16, 24]) get().placeNodes(new Map([['d', { x, y: 0 }]]), 'move:1');
    get().endMerge();
    get().placeNodes(new Map([['d', { x: 80, y: 0 }]]), 'move:2');
    expect(get().past).toHaveLength(2);
    get().undo();
    expect(get().flow.nodes[0]!.x).toBe(24);
    get().undo();
    expect(get().flow.nodes[0]!.x).toBe(0);
    get().setParam('d', 'set', 'weather');
    get().setParam('d', 'set', 'products');
    expect(get().past).toHaveLength(1);
  });

  it('does not calculate when nodes move', () => {
    const { get } = start();
    const { results } = get();
    get().placeNodes(new Map([['d', { x: 80, y: 0 }]]), 'move');
    expect(get().results).toBe(results);
  });

  it('adds a connected node from either end of a wire', () => {
    const { get } = start();
    get().addConnected('chart', { x: 0, y: 500 }, { node: 'd', port: 'out', side: 'out' });
    const added = get().flow.nodes.at(-1)!;
    expect(added.params).toMatchObject({ x: 'date', y: 'qty' });
    expect([...get().selection.nodes]).toEqual([added.id]);
    get().addConnected('sample', { x: 0, y: 900 }, { node: 'g', port: 'in', side: 'in' });
    expect(get().results.get('g')?.status).toBe('ok');
  });

  it('copies nodes with the wires between them, and gives new ids', () => {
    const { get } = start();
    get().connect(wire('d', 'g'));
    get().connect(wire('g', 'c'));
    get().select({ nodes: ['d', 'g'] });
    get().copy();
    get().paste();
    get().paste();
    expect(get().flow.nodes).toHaveLength(7);
    expect(new Set(get().flow.nodes.map((item) => item.id)).size).toBe(7);
    expect(get().flow.edges).toHaveLength(4);
    expect(new Set(get().flow.edges.map((edge) => edge.id)).size).toBe(4);
    const xs = get().flow.nodes.filter((item) => item.type === 'sample').map((item) => item.x);
    expect(new Set(xs).size).toBe(3);
  });

  it('removes the selection and brings it back with undo', () => {
    const { get } = start();
    get().connect(wire('d', 'g'));
    get().select({ nodes: ['g'] });
    get().removeSelection();
    expect(get().flow).toMatchObject({ nodes: { length: 2 }, edges: [] });
    get().undo();
    expect(get().flow.edges).toHaveLength(1);
    expect([...get().selection.nodes]).toEqual(['g']);
  });

  it('keeps old results available after undoing back to an earlier flow', () => {
    const { get } = start(flowOf([node('n', 'number', { value: 1 }), node('f', 'figure')], 'n > f'));
    get().setParam('n', 'value', 7);
    expect(get().calculated).toBe(2);
    get().undo();
    expect(get().results.get('f')).toMatchObject({ outputs: { out: { number: 1 } } });
  });
});
