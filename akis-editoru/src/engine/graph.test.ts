import { flowOf, node } from '../test/flow';
import { checkConnection, connect, downstream, removeItems, topologicalOrder } from './graph';

const flow = flowOf([node('a', 'sample'), node('b', 'sort'), node('c', 'sort'), node('n', 'number'), node('t', 'text')], 'a > b', 'b > c');
const check = (source: string, target: string, targetPort = 'in', sourcePort = 'out') => checkConnection(flow, { source, sourcePort, target, targetPort });

describe('checkConnection', () => {
  it('allows equal types, and a number where text is expected', () => {
    expect(check('a', 'c')).toEqual({ ok: true });
    expect(check('n', 'b', 'limit')).toEqual({ ok: true });
    const withFilter = flowOf([node('n', 'number'), node('f', 'filter')]);
    expect(checkConnection(withFilter, { source: 'n', sourcePort: 'out', target: 'f', targetPort: 'value' })).toEqual({ ok: true });
  });
  it('says why a wire is refused', () => {
    expect(check('n', 'b')).toEqual({ ok: false, reason: '“Table” needs a table, this is a number' });
    expect(check('t', 'b', 'limit')).toMatchObject({ ok: false });
    expect(check('c', 'b')).toEqual({ ok: false, reason: 'This would make a loop' });
    expect(check('b', 'b')).toMatchObject({ reason: 'A node cannot feed itself' });
    expect(check('a', 'b', 'nope')).toMatchObject({ reason: 'This port does not exist' });
  });
});

it('replaces the wire on an occupied input', () => {
  const next = connect(flow, { source: 'a', sourcePort: 'out', target: 'c', targetPort: 'in' }, 'new');
  expect(next.edges.map((edge) => edge.id)).toEqual(['e1', 'new']);
});

it('removes the wires of a removed node', () => {
  expect(removeItems(flow, new Set(['b']), new Set())).toMatchObject({ nodes: { length: 4 }, edges: [] });
});

it('finds everything downstream', () => expect([...downstream(flow, 'a')]).toEqual(['a', 'b', 'c']));

it('orders sources before targets and leaves loops out', () => {
  const reversed = { ...flow, nodes: flow.nodes.toReversed() };
  const ids = topologicalOrder(reversed).map((item) => item.id);
  expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'));
  expect(ids.indexOf('b')).toBeLessThan(ids.indexOf('c'));
  const loop = flowOf([node('x', 'sort'), node('y', 'sort'), node('z', 'sample')], 'x > y', 'y > x');
  expect(topologicalOrder(loop).map((item) => item.id)).toEqual(['z']);
});
