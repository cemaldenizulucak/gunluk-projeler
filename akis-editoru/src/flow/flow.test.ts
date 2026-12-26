import { EXAMPLES } from '../data/examples';
import type { Flow } from '../engine/graph';
import { defOf, NODE_TYPES } from '../engine/nodes';
import { flowOf, node } from '../test/flow';
import { fromFile, toFile } from './file';
import { freeSpot, nodeRect, nodeSize, overlaps, portPoint, wireCurve } from './geometry';
import { arrange, countCrossings, separate } from './layout';
import { fitView, MAX_ZOOM, pinch, revealRect, toWorld, zoomAt } from './viewport';
import { findTarget, openPorts, typesFor } from './wiring';

describe('geometry', () => {
  it('keeps every port inside its node', () => {
    for (const type of NODE_TYPES) {
      const item = node('x', type);
      const { width, height } = nodeSize(item);
      for (const port of defOf(type).inputs) expect(portPoint(item, 'in', port.id)).toMatchObject({ x: 0 });
      for (const port of defOf(type).outputs) {
        const point = portPoint(item, 'out', port.id);
        expect(point.x).toBe(width);
        expect(point.y).toBeLessThan(height);
      }
    }
  });
  it('makes wires leave to the right, also when they run backwards', () => {
    const [from, first, second, to] = wireCurve({ x: 300, y: 0 }, { x: 0, y: 50 });
    expect(first.x).toBeGreaterThan(from.x);
    expect(second.x).toBeLessThan(to.x);
  });
  it('finds a free spot for a new node', () => {
    const flow = flowOf([node('a', 'number')]);
    const spot = freeSpot(flow, 'chart', { x: 3, y: 3 });
    expect(overlaps(nodeRect(flow.nodes[0]!), { ...spot, ...nodeSize({ type: 'chart' }) })).toBe(false);
  });
});

describe('viewport', () => {
  const view = { x: 10, y: 20, zoom: 0.5 };
  it('keeps the point under the pointer when zooming, also at the limit', () => {
    const anchor = { x: 200, y: 100 };
    expect(toWorld(zoomAt(view, anchor, 1.5), anchor)).toEqual(toWorld(view, anchor));
    expect(zoomAt(view, anchor, 100).zoom).toBe(MAX_ZOOM);
  });
  it('keeps both fingers on their world points in a pinch', () => {
    const next = pinch(view, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 50, y: 30 }, { x: 250, y: 30 }]);
    expect(toWorld(next, { x: 50, y: 30 })).toEqual(toWorld(view, { x: 0, y: 0 }));
    expect(toWorld(next, { x: 250, y: 30 })).toEqual(toWorld(view, { x: 100, y: 0 }));
  });
  it('fits content, or shows its start when it would get too small', () => {
    const bounds = { x: 100, y: 0, width: 2000, height: 100 };
    const fitted = fitView(bounds, { width: 564, height: 400 });
    expect(fitted.zoom).toBe(0.25);
    expect(fitted.x + 100 * fitted.zoom).toBeCloseTo(32);
    const readable = fitView(bounds, { width: 564, height: 400 }, 32, 0.6);
    expect(readable.zoom).toBe(0.6);
    expect(readable.x + 100 * readable.zoom).toBeCloseTo(32);
  });
  it('reveals a hidden rectangle and leaves a visible one alone', () => {
    const screen = { width: 400, height: 300 };
    const still = { x: 0, y: 0, zoom: 1 };
    expect(revealRect(still, { x: 50, y: 50, width: 100, height: 50 }, screen)).toBe(still);
    expect(revealRect(still, { x: 350, y: 50, width: 100, height: 50 }, screen)).toEqual({ x: -66, y: 0, zoom: 1 });
    expect(revealRect(still, { x: -20, y: 50, width: 100, height: 50 }, screen).x).toBe(36);
  });
});

describe('arrange', () => {
  const place = (flow: Flow): Flow => {
    const positions = arrange(flow);
    return { ...flow, nodes: flow.nodes.map((item) => ({ ...item, ...positions.get(item.id)! })) };
  };
  const expectTidy = (flow: Flow) => {
    const rects = flow.nodes.map(nodeRect);
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
    for (const edge of flow.edges) {
      const [source, target] = [edge.source, edge.target].map((id) => nodeRect(flow.nodes.find((item) => item.id === id)!));
      expect(source!.x + source!.width).toBeLessThan(target!.x);
    }
  };

  it.each(EXAMPLES.map((example) => [example.title, example] as const))('%s: no overlaps, wires run right', (_, example) => expectTidy(place(example.flow())));

  it('handles separate parts, single nodes and an empty flow', () => {
    expect(arrange({ nodes: [], edges: [] }).size).toBe(0);
    expectTidy(place(flowOf([node('a', 'sample'), node('b', 'sort'), node('c', 'chart'), node('d', 'number')], 'a > b')));
  });

  it('handles random graphs', () => {
    let seed = 5;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 25; round++) {
      const nodes = Array.from({ length: 14 }, (_, i) => node(`n${i}`, i === 0 ? 'sample' : (['sort', 'join', 'filter', 'chart'] as const)[random(4)]!));
      const wires = nodes.slice(1).flatMap((item, i) => {
        const sources = nodes.slice(0, i + 1).filter((other) => other.type !== 'chart');
        const pick = () => sources[random(sources.length)]!.id;
        return item.type === 'join' ? [`${pick()} > ${item.id}`, `${pick()} > ${item.id}.other`] : [`${pick()} > ${item.id}`];
      });
      expectTidy(place(flowOf(nodes, ...wires)));
    }
  });

  it('puts a late input next to the node that uses it', () => {
    const flow = place(flowOf([node('s', 'sample'), node('a', 'sort'), node('b', 'sort'), node('n', 'number')], 's > a', 'a > b', 'n > b.limit'));
    const x = Object.fromEntries(flow.nodes.map((item) => [item.id, item.x]));
    expect(x.n).toBe(x.a);
  });

  it('removes an avoidable crossing', () => {
    const flow = place(flowOf([node('a', 'sample'), node('b', 'sample'), node('forB', 'chart'), node('forA', 'chart'), node('j', 'join')], 'a > forA', 'b > forB', 'a > j', 'b > j.other'));
    const y = Object.fromEntries(flow.nodes.map((item) => [item.id, item.y]));
    expect(Math.sign(y.a! - y.b!)).toBe(Math.sign(y.forA! - y.forB!));
  });

  it('counts crossings', () => {
    const items = new Map([['a', { after: ['d'] }], ['b', { after: ['c'] }], ['c', { after: [] }], ['d', { after: [] }]]);
    expect(countCrossings([['a', 'b'], ['c', 'd']], items)).toBe(1);
    expect(countCrossings([['a', 'b'], ['d', 'c']], items)).toBe(0);
  });

  it('separates items around their wishes', () => {
    expect(separate([0, 0], [10, 10], 10)).toEqual([-15, 15]);
    expect(separate([0, 100], [10, 10], 10)).toEqual([0, 100]);
  });
});

describe('dragging wires', () => {
  const flow = flowOf([node('d', 'sample'), node('n', 'number', {}, { x: 0, y: 300 }), node('s', 'sort', {}, { x: 400, y: 0 })], 'd > s');
  const from = (id: string) => ({ node: id, port: 'out', side: 'out' }) as const;

  it('knows which ports are open', () => {
    expect([...openPorts(flow, from('n'))]).toEqual(['s/limit']);
    expect([...openPorts(flow, { node: 's', port: 'limit', side: 'in' })]).toEqual(['n/out']);
  });
  it('snaps to the nearest port and explains a wrong one', () => {
    const limit = portPoint(flow.nodes[2]!, 'in', 'limit');
    expect(findTarget(flow, from('n'), { x: limit.x - 8, y: limit.y + 3 }, 26)).toMatchObject({ ok: true, connection: { target: 's', targetPort: 'limit' } });
    expect(findTarget(flow, from('n'), portPoint(flow.nodes[2]!, 'in', 'in'), 5)).toMatchObject({ ok: false, reason: expect.stringContaining('needs a table') });
  });
  it('uses the first fitting port when dropped on the body of a node', () => {
    expect(findTarget(flow, from('n'), { x: 500, y: 90 }, 10)).toMatchObject({ ok: true, connection: { targetPort: 'limit' } });
    expect(findTarget(flow, from('n'), { x: 900, y: 900 }, 10)).toBeNull();
  });
  it('offers only node types that fit', () => {
    expect(typesFor(flow, from('n'))).toEqual(['filter', 'formula', 'sort', 'math', 'sentence', 'figure']);
    expect(typesFor(flow, { node: 's', port: 'limit', side: 'in' })).toEqual(['number', 'total', 'math']);
  });
});

describe('files', () => {
  it('survives a round trip', () => {
    const flow = EXAMPLES[1]!.flow();
    expect(fromFile(toFile(flow))).toEqual(flow);
  });
  const file = (change: object) => JSON.stringify({ app: 'millrace', version: 1, nodes: [], edges: [], ...change });
  const raw = (id: string, type: string, params = {}) => ({ id, type, x: 0, y: 0, params });
  const wire = (source: string, target: string) => ({ source, sourcePort: 'out', target, targetPort: 'in' });
  it.each([
    ['no JSON', '{', 'not valid JSON'],
    ['another app', '{"nodes":[],"edges":[]}', 'not a Millrace flow'],
    ['a newer version', file({ version: 2 }), 'newer version'],
    ['an unknown node type', file({ nodes: [raw('a', 'toString')] }), 'does not know the node type'],
    ['a missing position', file({ nodes: [{ id: 'a', type: 'text' }] }), 'has no position'],
    ['the same id twice', file({ nodes: [raw('a', 'text'), raw('a', 'text')] }), 'used twice'],
    ['a loop', file({ nodes: [raw('a', 'sort'), raw('b', 'sort')], edges: [wire('a', 'b'), wire('b', 'a')] }), 'would make a loop'],
    ['a wire to nowhere', file({ nodes: [raw('a', 'sort')], edges: [wire('a', 'b')] }), 'does not exist'],
  ])('refuses %s', (_, source, message) => expect(() => fromFile(source)).toThrow(message));
  it('replaces unsuitable settings with defaults', () => {
    const flow = fromFile(file({ nodes: [raw('a', 'number', { value: 'x', max: 5, extra: 1 }), raw('b', 'sort', { direction: 'sideways' })] }));
    expect(flow.nodes[0]!.params).toEqual({ value: 10, min: 0, max: 5, step: 1 });
    expect(flow.nodes[1]!.params.direction).toBe('down');
  });
});
