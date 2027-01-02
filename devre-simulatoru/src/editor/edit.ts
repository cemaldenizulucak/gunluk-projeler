import {
  circuitOf,
  dropLooseWires,
  findNode,
  freeName,
  inputPorts,
  isGate,
  newId,
  outputPorts,
  partsInside,
  samePin,
  withCircuit,
  type Circuit,
  type Design,
  type Node,
  type Pin,
  type Wire,
} from '../engine/circuit';
import { boundsOf, nodeRect, nodeSize, pinPoint, snap } from './geometry';

/** Changes to a design. None of them touch the one they are given. */

/** Why two pins cannot be connected, or null when they can. */
export function refusal(a: { side: 'in' | 'out' }, b: { side: 'in' | 'out' }): string | null {
  if (a.side !== b.side) return null;
  return a.side === 'out' ? 'Both of these are outputs. Connect an output to an input.' : 'Both of these are inputs. Connect an input to an output.';
}

/** An input holds one wire, so a new one takes the place of the old one. */
export function connect(circuit: Circuit, from: Pin, to: Pin): Circuit {
  const old = circuit.wires.find((wire) => samePin(wire.to, to));
  if (old && samePin(old.from, from)) return circuit;
  return { ...circuit, wires: [...circuit.wires.filter((wire) => wire !== old), { from, to }] };
}

export function updateNode(design: Design, circuitId: string, id: string, change: Partial<Node>): Design {
  const circuit = circuitOf(design, circuitId);
  return dropLooseWires(withCircuit(design, { ...circuit, nodes: circuit.nodes.map((node) => (node.id === id ? { ...node, ...change } : node)) }));
}

export function removeItems(design: Design, circuitId: string, nodes: ReadonlySet<string>, wires: ReadonlySet<string>): Design {
  const circuit = circuitOf(design, circuitId);
  return dropLooseWires(
    withCircuit(design, {
      ...circuit,
      nodes: circuit.nodes.filter((node) => !nodes.has(node.id)),
      wires: circuit.wires.filter((wire) => !wires.has(`${wire.to.node}:${wire.to.port}`)),
    }),
  );
}

export interface Clip {
  nodes: Node[];
  wires: Wire[];
}

export function copyItems(circuit: Circuit, ids: ReadonlySet<string>): Clip {
  return { nodes: circuit.nodes.filter((node) => ids.has(node.id)), wires: circuit.wires.filter((wire) => ids.has(wire.from.node) && ids.has(wire.to.node)) };
}

/** Adds copies with new ids. Switches and lamps get free names. */
export function pasteItems(circuit: Circuit, clip: Clip, offset: number): { circuit: Circuit; added: string[] } {
  const ids = new Map(clip.nodes.map((node) => [node.id, newId()]));
  let next = circuit;
  for (const node of clip.nodes) {
    const copy: Node = { ...node, id: ids.get(node.id)!, x: node.x + offset, y: node.y + offset };
    if (node.name !== undefined) copy.name = next.nodes.some((other) => other.name === node.name) ? freeName(next, node.kind) : node.name;
    next = { ...next, nodes: [...next.nodes, copy] };
  }
  const move = (pin: Pin): Pin => ({ ...pin, node: ids.get(pin.node)! });
  return { circuit: { ...next, wires: [...next.wires, ...clip.wires.map((wire) => ({ from: move(wire.from), to: move(wire.to) }))] }, added: [...ids.values()] };
}

/** Adds a circuit from the parts library, with everything it is made of. Circuits that are already there stay as they are. */
export function importPart(design: Design, library: Design, id: string): Design {
  if (design.circuits[id]) return design;
  const added = [...partsInside(library, id)].filter((part) => !design.circuits[part]).map((part) => [part, library.circuits[part]!]);
  return { circuits: { ...design.circuits, ...Object.fromEntries(added) } };
}

/** A part cannot hold itself, not even through another part. */
export const canPlace = (design: Design, into: string, part: string) => !partsInside(design, part).has(into);

export const partible = (circuit: Circuit, ids: ReadonlySet<string>) => circuit.nodes.filter((node) => ids.has(node.id) && (isGate(node.kind) || node.kind === 'part'));

/**
 * Turns the selected gates into a part and puts that part in their place.
 * Every signal that comes in becomes an input, every signal that is used outside becomes an output.
 */
export function makePart(design: Design, circuitId: string, selected: ReadonlySet<string>, name: string): { design: Design; node: string } | null {
  const circuit = circuitOf(design, circuitId);
  const inside = partible(circuit, selected);
  if (inside.length === 0) return null;
  const ids = new Set(inside.map((node) => node.id));
  const bounds = boundsOf(inside.map((node) => nodeRect(design, node)))!;
  const partId = newId();
  const instance = newId();
  let part: Circuit = { id: partId, name, nodes: inside, wires: circuit.wires.filter((wire) => ids.has(wire.from.node) && ids.has(wire.to.node)) };
  const outer = circuit.wires.filter((wire) => !ids.has(wire.from.node) && !ids.has(wire.to.node));

  const addPin = (kind: 'input' | 'output', near: Node | undefined, x: number, y: number): string => {
    const wanted = near?.name;
    const taken = part.nodes.some((node) => node.name === wanted);
    const id = newId();
    part = { ...part, nodes: [...part.nodes, { id, kind, x, y, name: wanted && !taken ? wanted : freeName(part, kind) }] };
    return id;
  };
  /** Pins stay in the order of the wires they replace, but not on top of each other. */
  const spread = (heights: number[]) => {
    const placed: number[] = [];
    for (const height of heights) placed.push(Math.max(snap(height - 20), (placed.at(-1) ?? -Infinity) + 60));
    return placed;
  };
  const pinOf = (pin: Pin, side: 'in' | 'out') => pinPoint(design, findNode(circuit, pin.node)!, side, pin.port);
  const groupBy = (wires: readonly Wire[]) => {
    const groups: { from: Pin; wires: Wire[] }[] = [];
    for (const wire of wires) {
      const group = groups.find(({ from }) => samePin(from, wire.from));
      if (group) group.wires.push(wire);
      else groups.push({ from: wire.from, wires: [wire] });
    }
    return groups;
  };

  const incoming = groupBy(circuit.wires.filter((wire) => !ids.has(wire.from.node) && ids.has(wire.to.node)));
  incoming.sort((a, b) => pinOf(a.from, 'out').y - pinOf(b.from, 'out').y);
  const inHeights = spread(incoming.map(({ from }) => pinOf(from, 'out').y));
  incoming.forEach(({ from, wires }, i) => {
    const pin = addPin('input', findNode(circuit, from.node), bounds.x - 140, inHeights[i]!);
    part = { ...part, wires: [...part.wires, ...wires.map(({ to }) => ({ from: { node: pin, port: 'out' }, to }))] };
    outer.push({ from, to: { node: instance, port: pin } });
  });

  const outgoing = groupBy(circuit.wires.filter((wire) => ids.has(wire.from.node) && !ids.has(wire.to.node)));
  // A result that nobody reads yet would be out of reach inside the part, so it gets a pin as well.
  for (const node of inside)
    for (const port of outputPorts(design, node)) {
      const from = { node: node.id, port };
      if (!circuit.wires.some((wire) => samePin(wire.from, from))) outgoing.push({ from, wires: [] });
    }
  outgoing.sort((a, b) => pinOf(a.from, 'out').y - pinOf(b.from, 'out').y);
  const outHeights = spread(outgoing.map(({ from }) => pinOf(from, 'out').y));
  outgoing.forEach(({ from, wires }, i) => {
    const target = wires.map((wire) => findNode(circuit, wire.to.node)).find((node) => node?.kind === 'output');
    const pin = addPin('output', target, bounds.x + bounds.width + 80, outHeights[i]!);
    part = { ...part, wires: [...part.wires, { from, to: { node: pin, port: '0' } }] };
    outer.push(...wires.map(({ to }) => ({ from: { node: instance, port: pin }, to })));
  });

  const withPart = withCircuit(design, part);
  const placed: Node = { id: instance, kind: 'part', part: partId, x: 0, y: 0 };
  const size = nodeSize(withPart, placed);
  placed.x = snap(bounds.x + (bounds.width - size.width) / 2);
  placed.y = snap(bounds.y + (bounds.height - size.height) / 2);
  return { design: withCircuit(withPart, { ...circuit, nodes: [...circuit.nodes.filter((node) => !ids.has(node.id)), placed], wires: outer }), node: instance };
}

/** Pins that have no wire yet, as readable names. */
export function openInputs(design: Design, circuit: Circuit): { node: string; port: string }[] {
  const wired = new Set(circuit.wires.map((wire) => `${wire.to.node}:${wire.to.port}`));
  return circuit.nodes.flatMap((node) =>
    node.kind === 'output' || node.kind === 'digit'
      ? []
      : inputPorts(design, node)
          .filter((port) => !wired.has(`${node.id}:${port}`))
          .map((port) => ({ node: node.id, port })),
  );
}
