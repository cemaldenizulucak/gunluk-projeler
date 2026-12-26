import { inputPort, nodeTitle, topologicalOrder, type Flow, type FlowEdge, type FlowNode } from './graph';
import { defOf } from './nodes';
import { FlowError, type Value } from './values';

export type Result =
  | { status: 'ok'; outputs: Record<string, Value> }
  /** The node itself has a problem. */
  | { status: 'error'; message: string }
  /** The node is fine but something before it has a problem, or an input is empty. */
  | { status: 'waiting'; message: string };

export type Results = ReadonlyMap<string, Result>;

interface CacheEntry {
  params: FlowNode['params'];
  inputs: (Value | undefined)[];
  result: Result;
}

export interface RunReport {
  results: Results;
  /** How many nodes were calculated. The rest came from the cache. */
  calculated: number;
}

/**
 * Runs a flow and remembers every result. A node is calculated again only when its own settings or one of the
 * values on its inputs changed. Both are compared by reference, which works because nothing here is mutated.
 */
export function createRunner(): (flow: Flow) => RunReport {
  let cache = new Map<string, CacheEntry>();

  return (flow) => {
    const results = new Map<string, Result>();
    const nextCache = new Map<string, CacheEntry>();
    const wires = new Map(flow.edges.map((edge) => [`${edge.target}/${edge.targetPort}`, edge]));
    const titles = new Map(flow.nodes.map((node) => [node.id, nodeTitle(node)]));
    let calculated = 0;

    for (const node of topologicalOrder(flow)) {
      const { inputs: ports } = defOf(node.type);
      const blocked = findBlocked(node, wires, results, titles);
      if (blocked) {
        // Keep the message object stable too, so unchanged nodes do not render again.
        const previous = cache.get(node.id);
        const same = previous?.result.status === 'waiting' && previous.result.message === blocked;
        const result: Result = same ? previous.result : { status: 'waiting', message: blocked };
        results.set(node.id, result);
        nextCache.set(node.id, { params: node.params, inputs: [], result });
        continue;
      }
      const inputs = ports.map((port) => readWire(wires.get(`${node.id}/${port.id}`), results));
      const cached = cache.get(node.id);
      const fresh = cached && cached.result.status !== 'waiting' && cached.params === node.params && inputs.every((value, index) => value === cached.inputs[index]);
      const result = fresh ? cached.result : runNode(node, inputs);
      if (!fresh) calculated++;
      results.set(node.id, result);
      nextCache.set(node.id, { params: node.params, inputs, result });
    }
    cache = nextCache;
    return { results, calculated };
  };
}

function readWire(edge: FlowEdge | undefined, results: Results): Value | undefined {
  const result = edge && results.get(edge.source);
  return result?.status === 'ok' ? result.outputs[edge!.sourcePort] : undefined;
}

function findBlocked(node: FlowNode, wires: ReadonlyMap<string, FlowEdge>, results: Results, titles: ReadonlyMap<string, string>): string | null {
  for (const port of defOf(node.type).inputs) {
    const edge = wires.get(`${node.id}/${port.id}`);
    if (!edge) {
      if (!port.optional) return `Connect “${port.label}”`;
    } else if (results.get(edge.source)?.status !== 'ok') return `Waiting for “${titles.get(edge.source) ?? '?'}”`;
  }
  return null;
}

function runNode(node: FlowNode, inputs: (Value | undefined)[]): Result {
  const def = defOf(node.type);
  const value = (port: string) => inputs[def.inputs.findIndex((input) => input.id === port)];
  try {
    return {
      status: 'ok',
      outputs: def.run({
        params: node.params,
        value,
        table: (port) => {
          const input = value(port);
          if (input?.type !== 'table') throw new FlowError(`“${inputPort(node, port)?.label}” needs a table`);
          return input.table;
        },
        number: (port) => {
          const input = value(port);
          if (input?.type !== 'number') throw new FlowError(`“${inputPort(node, port)?.label}” needs a number`);
          return input.number;
        },
      }),
    };
  } catch (error) {
    if (error instanceof FlowError) return { status: 'error', message: error.message };
    throw error;
  }
}
