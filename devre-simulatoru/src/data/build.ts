import type { Circuit, Node, Wire } from '../engine/circuit';

type Row = [id: string, kind: string, x: number, y: number, extra?: Partial<Node>];

/** Writes a circuit in short form. Wires read "from > to", with ".port" where a node has more than one pin. */
export function build(id: string, name: string, rows: Row[], wires: string): Circuit {
  const nodes = rows.map(([nodeId, kind, x, y, extra]): Node =>
    kind.startsWith('part:') ? { id: nodeId, kind: 'part', part: kind.slice(5), x, y, ...extra } : { id: nodeId, kind: kind as Node['kind'], x, y, ...extra },
  );
  const pin = (text: string, port: string) => {
    const [node, given] = text.trim().split('.');
    return { node: node!, port: given ?? port };
  };
  return {
    id,
    name,
    nodes,
    wires: wires
      .trim()
      .split(/\n|,/)
      .map((line): Wire => {
        const [from, to] = line.split('>');
        return { from: pin(from!, 'out'), to: pin(to!, '0') };
      }),
  };
}
