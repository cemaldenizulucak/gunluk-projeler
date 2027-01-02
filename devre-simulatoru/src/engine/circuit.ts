/** The saved shape of a design: one main circuit plus the parts it uses. Every change makes new objects. */

export const GATES = ['and', 'or', 'not', 'nand', 'nor', 'xor', 'xnor', 'delay'] as const;
export const KINDS = [...GATES, 'input', 'clock', 'output', 'digit', 'part'] as const;
export type Gate = (typeof GATES)[number];
export type Kind = (typeof KINDS)[number];

export interface Node {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  /** Inputs, clocks, outputs and digits. */
  name?: string;
  /** Number of inputs of an AND, OR, NAND, NOR, XOR or XNOR gate. */
  inputs?: number;
  /** Ticks a gate needs to answer. */
  delay?: number;
  /** Position of a switch. */
  on?: boolean;
  /** Ticks a clock stays on, and then off. */
  half?: number;
  /** Circuit that a part stands for. */
  part?: string;
}

export interface Pin {
  node: string;
  /** Gates use "0", "1", … and "out". A part uses the id of the input or output node inside it. */
  port: string;
}

export interface Wire {
  from: Pin;
  to: Pin;
}

export interface Circuit {
  id: string;
  name: string;
  nodes: readonly Node[];
  wires: readonly Wire[];
}

export interface Design {
  circuits: Readonly<Record<string, Circuit>>;
}

export const MAIN = 'main';
export const LIMITS = { inputs: 4, delay: 9, half: 50, nodes: 400, flat: 4000 } as const;

export const isGate = (kind: Kind): kind is Gate => (GATES as readonly string[]).includes(kind);
export const hasInputCount = (kind: Kind) => isGate(kind) && kind !== 'not' && kind !== 'delay';
export const delayOf = (node: Node) => node.delay ?? 1;
export const halfOf = (node: Node) => node.half ?? 10;
export const wireKey = (wire: Wire) => `${wire.to.node}:${wire.to.port}`;
export const samePin = (a: Pin, b: Pin) => a.node === b.node && a.port === b.port;

export function circuitOf(design: Design, id: string): Circuit {
  const circuit = design.circuits[id];
  if (!circuit) throw new Error(`There is no circuit "${id}".`);
  return circuit;
}

export const findNode = (circuit: Circuit, id: string) => circuit.nodes.find((node) => node.id === id);

/** Nodes of one kind from top to bottom. This is the order of truth table columns and of the pins on a part. */
export function nodesInOrder(circuit: Circuit, ...kinds: Kind[]): Node[] {
  return circuit.nodes.filter((node) => kinds.includes(node.kind)).sort((a, b) => a.y - b.y || a.x - b.x);
}

const INPUT_PORTS = ['0', '1', '2', '3'];

export function inputPorts(design: Design, node: Node): string[] {
  switch (node.kind) {
    case 'input':
    case 'clock':
      return [];
    case 'not':
    case 'delay':
    case 'output':
      return ['0'];
    case 'digit':
      return INPUT_PORTS;
    case 'part':
      return nodesInOrder(circuitOf(design, node.part!), 'input', 'clock').map((inner) => inner.id);
    default:
      return INPUT_PORTS.slice(0, node.inputs ?? 2);
  }
}

export function outputPorts(design: Design, node: Node): string[] {
  if (node.kind === 'output' || node.kind === 'digit') return [];
  if (node.kind === 'part') return nodesInOrder(circuitOf(design, node.part!), 'output').map((inner) => inner.id);
  return ['out'];
}

/** The circuit itself and every circuit placed somewhere inside it. */
export function partsInside(design: Design, id: string, found = new Set<string>()): Set<string> {
  if (found.has(id)) return found;
  found.add(id);
  for (const node of circuitOf(design, id).nodes) if (node.part) partsInside(design, node.part, found);
  return found;
}

/** Walks from the main circuit into parts. Null when a step no longer exists. */
export function circuitAt(design: Design, path: readonly string[]): Circuit | null {
  let circuit: Circuit | undefined = design.circuits[MAIN];
  for (const id of path) {
    const part: string | undefined = circuit && findNode(circuit, id)?.part;
    circuit = part ? design.circuits[part] : undefined;
  }
  return circuit ?? null;
}

export function withCircuit(design: Design, circuit: Circuit): Design {
  return { circuits: { ...design.circuits, [circuit.id]: circuit } };
}

/** Removes wires whose pins are gone, for example after an input was deleted inside a part. */
export function dropLooseWires(design: Design): Design {
  const circuits: Record<string, Circuit> = {};
  for (const circuit of Object.values(design.circuits)) {
    const ins = new Map(circuit.nodes.map((node) => [node.id, inputPorts(design, node)]));
    const outs = new Map(circuit.nodes.map((node) => [node.id, outputPorts(design, node)]));
    const wires = circuit.wires.filter((wire) => outs.get(wire.from.node)?.includes(wire.from.port) && ins.get(wire.to.node)?.includes(wire.to.port));
    circuits[circuit.id] = wires.length === circuit.wires.length ? circuit : { ...circuit, wires };
  }
  return { circuits };
}

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** A, B, C for inputs; Z, Y, X for outputs. */
export function freeName(circuit: Circuit, kind: Kind): string {
  const taken = new Set(circuit.nodes.map((node) => node.name));
  const letters = kind === 'input' ? LETTERS : kind === 'output' ? LETTERS.toReversed() : [];
  const letter = letters.find((name) => !taken.has(name));
  if (letter) return letter;
  const base = { input: 'In', output: 'Out', clock: 'Clock', digit: 'Digit' }[kind as string] ?? 'Node';
  if (kind === 'clock' && !taken.has(base)) return base;
  let number = 1;
  while (taken.has(`${base} ${number}`)) number++;
  return `${base} ${number}`;
}

let counter = 0;
export const newId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}`;

export const KIND_NAMES: Record<Kind, string> = {
  and: 'AND',
  or: 'OR',
  not: 'NOT',
  nand: 'NAND',
  nor: 'NOR',
  xor: 'XOR',
  xnor: 'XNOR',
  delay: 'Delay',
  input: 'Switch',
  clock: 'Clock',
  output: 'Lamp',
  digit: 'Digit',
  part: 'Part',
};

export function labelOf(design: Design, node: Node): string {
  if (node.kind === 'part') return design.circuits[node.part!]?.name ?? 'Part';
  return node.name || KIND_NAMES[node.kind];
}
