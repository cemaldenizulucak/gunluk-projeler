import { circuitOf, delayOf, findNode, halfOf, inputPorts, isGate, LIMITS, type Circuit, type Design, type Gate } from './circuit';

/** One signal: a switch, a clock or a gate together with its output. Parts are gone here; only what is inside them is left. */
export interface Net {
  /** Ids of the parts around it and its own id, joined with "/". */
  key: string;
  kind: 'input' | 'clock' | Gate;
  delay: number;
  half: number;
  on: boolean;
  /** Net behind each input, or -1 when nothing is connected. */
  sources: number[];
  /** Gates that read this net. */
  readers: number[];
}

export interface Netlist {
  nets: Net[];
  index: ReadonlyMap<string, number>;
  /** Net that drives an output pin, in any copy of any part. -1 when there is none. */
  output(path: readonly string[], node: string, port: string): number;
  /** Net that arrives at an input pin. */
  input(path: readonly string[], node: string, port: string): number;
}

interface Scope {
  key: string;
  circuit: Circuit;
  parent: Scope | null;
  /** Id of the part in the parent circuit. */
  instance: string;
  children: Map<string, Scope>;
}

export class TooLargeError extends Error {}

/** Opens up every part and finds out which net each pin belongs to. */
export function compile(design: Design, root: string): Netlist {
  const nets: Net[] = [];
  const index = new Map<string, number>();
  const gates: { net: Net; scope: Scope; node: string; ports: string[] }[] = [];

  const open = (circuit: Circuit, parent: Scope | null, instance: string): Scope => {
    const key = parent ? joinKey(parent.key, instance) : '';
    const scope: Scope = { key, circuit, parent, instance, children: new Map() };
    for (const node of circuit.nodes) {
      if (node.kind === 'part') {
        scope.children.set(node.id, open(circuitOf(design, node.part!), scope, node.id));
        continue;
      }
      const source = (node.kind === 'input' || node.kind === 'clock') && !parent;
      if (!source && !isGate(node.kind)) continue;
      if (nets.length >= LIMITS.flat) throw new TooLargeError(`This design has more than ${LIMITS.flat.toLocaleString('en')} gates, counting the ones inside parts.`);
      const net: Net = { key: joinKey(key, node.id), kind: node.kind as Net['kind'], delay: delayOf(node), half: halfOf(node), on: node.on ?? false, sources: [], readers: [] };
      index.set(net.key, nets.length);
      nets.push(net);
      if (isGate(node.kind)) gates.push({ net, scope, node: node.id, ports: inputPorts(design, node) });
    }
    return scope;
  };
  const top = open(circuitOf(design, root), null, '');

  const wires = new Map<Circuit, Map<string, { node: string; port: string }>>();
  const wireInto = (circuit: Circuit, node: string, port: string) => {
    let map = wires.get(circuit);
    if (!map) wires.set(circuit, (map = new Map(circuit.wires.map((wire) => [`${wire.to.node}:${wire.to.port}`, wire.from]))));
    return map.get(`${node}:${port}`);
  };

  // `seen` stops parts that only pass a signal through and are wired in a circle: nothing drives those.
  const fromInput = (scope: Scope, node: string, port: string, seen: Set<string>): number => {
    const key = `${joinKey(scope.key, node)}:${port}`;
    if (seen.has(key)) return -1;
    seen.add(key);
    const source = wireInto(scope.circuit, node, port);
    return source ? fromOutput(scope, source.node, source.port, seen) : -1;
  };
  const fromOutput = (scope: Scope, id: string, port: string, seen: Set<string>): number => {
    const own = index.get(joinKey(scope.key, id));
    if (own !== undefined) return own;
    const child = scope.children.get(id);
    if (child) return fromInput(child, port, '0', seen);
    // An input inside a part takes whatever is wired to the part.
    if (scope.parent && findNode(scope.circuit, id)) return fromInput(scope.parent, scope.instance, id, seen);
    return -1;
  };

  for (const { net, scope, node, ports } of gates) net.sources = ports.map((port) => fromInput(scope, node, port, new Set()));
  nets.forEach((net, id) => {
    for (const source of new Set(net.sources)) if (source >= 0) nets[source]!.readers.push(id);
  });

  const scopeAt = (path: readonly string[]) => path.reduce<Scope | undefined>((scope, id) => scope?.children.get(id), top);
  return {
    nets,
    index,
    output: (path, node, port) => {
      const scope = scopeAt(path);
      return scope ? fromOutput(scope, node, port, new Set()) : -1;
    },
    input: (path, node, port) => {
      const scope = scopeAt(path);
      return scope ? fromInput(scope, node, port, new Set()) : -1;
    },
  };
}

const joinKey = (parent: string, id: string) => (parent ? `${parent}/${id}` : id);

/** True when a signal can travel in a circle, which is what gives a circuit memory. */
export function hasLoop({ nets }: Netlist): boolean {
  const waiting = nets.map((net) => new Set(net.sources.filter((source) => source >= 0)).size);
  const ready = nets.flatMap((_, id) => (waiting[id] === 0 ? [id] : []));
  let done = 0;
  while (ready.length > 0) {
    done++;
    for (const reader of nets[ready.pop()!]!.readers) if (--waiting[reader]! === 0) ready.push(reader);
  }
  return done < nets.length;
}
