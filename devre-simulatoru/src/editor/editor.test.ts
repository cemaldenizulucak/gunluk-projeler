import { build } from '../data/build';
import { EXAMPLES } from '../data/examples';
import { LIBRARY } from '../data/library';
import { analyse } from '../engine/analysis';
import { circuitOf, MAIN, withCircuit, type Design } from '../engine/circuit';
import { canPlace, connect, copyItems, makePart, pasteItems, removeItems } from './edit';
import { nodeRect, pinPoint } from './geometry';
import { junctions, routeWires, simplify } from './router';

const all: [string, Design, string][] = [
  ...EXAMPLES.map((example): [string, Design, string] => [example.title, example.design, MAIN]),
  ...Object.keys(LIBRARY.circuits).map((id): [string, Design, string] => [id, LIBRARY, id]),
];

describe('wires', () => {
  it.each(all)('lead from pin to pin at right angles in "%s", around nodes and never on top of another signal', (_, design, id) => {
    const circuit = circuitOf(design, id);
    const routes = routeWires(design, circuit);
    expect(routes).toHaveLength(circuit.wires.length);
    const node = (key: string) => circuit.nodes.find((entry) => entry.id === key)!;
    const segments: { net: string; a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
    for (const { wire, points } of routes) {
      expect(points[0]).toEqual(pinPoint(design, node(wire.from.node), 'out', wire.from.port));
      expect(points.at(-1)).toEqual(pinPoint(design, node(wire.to.node), 'in', wire.to.port));
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1]!, points[i]!];
        expect(a.x === b.x || a.y === b.y).toBe(true);
        segments.push({ net: `${wire.from.node}:${wire.from.port}`, a, b });
        for (const rect of circuit.nodes.map((entry) => nodeRect(design, entry)))
          expect(Math.min(a.x, b.x) < rect.x + rect.width && Math.max(a.x, b.x) > rect.x && Math.min(a.y, b.y) < rect.y + rect.height && Math.max(a.y, b.y) > rect.y).toBe(false);
      }
    }
    for (const one of segments)
      for (const two of segments) {
        if (one.net === two.net) continue;
        for (const [along, across] of [
          ['x', 'y'],
          ['y', 'x'],
        ] as const) {
          if (one.a[across] !== one.b[across] || two.a[across] !== two.b[across] || one.a[across] !== two.a[across]) continue;
          const shared = Math.min(Math.max(one.a[along], one.b[along]), Math.max(two.a[along], two.b[along])) - Math.max(Math.min(one.a[along], one.b[along]), Math.min(two.a[along], two.b[along]));
          expect(shared).toBeLessThanOrEqual(0);
        }
      }
  });

  it('get a dot where a signal splits', () => {
    const { design } = EXAMPLES[0]!;
    expect(junctions(routeWires(design, circuitOf(design, MAIN))).map(({ net }) => net)).toEqual(['s:out']);
  });

  it('lose points that lie on a straight line', () => {
    expect(
      simplify([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 5, y: 0 },
        { x: 9, y: 0 },
        { x: 9, y: 4 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 9, y: 0 },
      { x: 9, y: 4 },
    ]);
  });
});

describe('editing', () => {
  const { design } = EXAMPLES[0]!;
  const main = circuitOf(design, MAIN);
  const table = (given: Design) => analyse(given, MAIN).rows;

  it('makes a part that behaves like the gates it replaces', () => {
    for (const ids of [['not'], ['not', 'low'], ['low', 'high', 'or'], ['not', 'low', 'high', 'or'], main.nodes.map((node) => node.id)]) {
      const made = makePart(design, MAIN, new Set(ids), 'Piece')!;
      expect(table(made.design)).toEqual(table(design));
      expect(circuitOf(made.design, MAIN).nodes.filter((node) => node.kind === 'part')).toHaveLength(1);
    }
  });

  it('takes pin names from the switches and lamps around the part', () => {
    const made = makePart(design, MAIN, new Set(['not', 'low', 'high', 'or']), 'Piece')!;
    const part = Object.values(made.design.circuits).find((circuit) => circuit.name === 'Piece')!;
    expect(part.nodes.flatMap((node) => node.name ?? [])).toEqual(['A', 'S', 'B', 'Z']);
  });

  it('makes a part out of parts, and refuses to put a part into itself', () => {
    const adder = EXAMPLES.find((example) => example.id === 'adder')!.design;
    const made = makePart(adder, MAIN, new Set(['f0', 'f1']), 'Two bits')!;
    expect(table(made.design)).toEqual(table(adder));
    const twoBits = Object.values(made.design.circuits).find((circuit) => circuit.name === 'Two bits')!.id;
    expect(canPlace(made.design, 'half-adder', twoBits)).toBe(false);
    expect(canPlace(made.design, twoBits, 'half-adder')).toBe(true);
  });

  it('replaces the wire of an input, because an input holds only one', () => {
    const next = connect(main, { node: 'a', port: 'out' }, { node: 'z', port: '0' });
    expect(next.wires).toHaveLength(main.wires.length);
    expect(next.wires.filter((wire) => wire.to.node === 'z')).toEqual([{ from: { node: 'a', port: 'out' }, to: { node: 'z', port: '0' } }]);
  });

  it('drops wires everywhere when a pin of a part is deleted', () => {
    const adder = EXAMPLES.find((example) => example.id === 'adder')!.design;
    const next = removeItems(adder, 'full-adder', new Set(['c']), new Set());
    expect(circuitOf(next, MAIN).wires.some((wire) => wire.to.port === 'c')).toBe(false);
    expect(circuitOf(next, MAIN).wires).toHaveLength(circuitOf(adder, MAIN).wires.length - 3);
  });

  it('copies items with the wires between them under free names', () => {
    const { circuit, added } = pasteItems(main, copyItems(main, new Set(['s', 'not'])), 30);
    expect(added).toHaveLength(2);
    expect(circuit.wires).toHaveLength(main.wires.length + 1);
    expect(circuit.nodes.find((node) => node.id === added[0])!.name).toBe('C');
    expect(() => routeWires(withCircuit(design, circuit), circuit)).not.toThrow();
  });
});

it('routes a self loop', () => {
  const circuit = build(MAIN, '', [['g', 'nand', 0, 0]], 'g > g.0');
  const [route] = routeWires({ circuits: { main: circuit } }, circuit);
  expect(route!.points.length).toBeGreaterThanOrEqual(5);
});
