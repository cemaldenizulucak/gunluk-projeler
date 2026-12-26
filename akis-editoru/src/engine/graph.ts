import { defOf, type NodeType, type Params, type Port } from './nodes';
import type { PortType } from './values';

export interface FlowNode {
  id: string;
  type: NodeType;
  /** Own name given by the user; empty means the standard title. */
  label: string;
  x: number;
  y: number;
  params: Params;
}

export interface FlowEdge {
  id: string;
  source: string;
  sourcePort: string;
  target: string;
  targetPort: string;
}

export interface Flow {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export type Connection = Omit<FlowEdge, 'id'>;

export const nodeTitle = (node: FlowNode): string => node.label || defOf(node.type).title;
export const findNode = (flow: Flow, id: string): FlowNode | undefined => flow.nodes.find((node) => node.id === id);
export const outputPort = (node: FlowNode, port: string): Port | undefined => defOf(node.type).outputs.find((output) => output.id === port);
export const inputPort = (node: FlowNode, port: string): Port | undefined => defOf(node.type).inputs.find((input) => input.id === port);

const TYPE_NAMES: Record<PortType, string> = { table: 'a table', number: 'a number', text: 'text' };

/** Numbers can go where text is expected. Nothing else is converted. */
export const accepts = (input: PortType, output: PortType): boolean => input === output || (input === 'text' && output === 'number');

/** Every node that receives data from `start`, directly or through others. Includes `start`. */
export function downstream(flow: Flow, start: string): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const edge of flow.edges) {
      if (edge.source === id && !seen.has(edge.target)) {
        seen.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return seen;
}

export type Check = { ok: true } | { ok: false; reason: string };

export function checkConnection(flow: Flow, connection: Connection): Check {
  const source = findNode(flow, connection.source);
  const target = findNode(flow, connection.target);
  const output = source && outputPort(source, connection.sourcePort);
  const input = target && inputPort(target, connection.targetPort);
  if (!output || !input) return { ok: false, reason: 'This port does not exist' };
  if (source === target) return { ok: false, reason: 'A node cannot feed itself' };
  if (!accepts(input.type, output.type)) return { ok: false, reason: `“${input.label}” needs ${TYPE_NAMES[input.type]}, this is ${TYPE_NAMES[output.type]}` };
  if (downstream(flow, connection.target).has(connection.source)) return { ok: false, reason: 'This would make a loop' };
  return { ok: true };
}

/** Adds a wire. An input holds one wire, so an existing one is replaced. */
export function connect(flow: Flow, connection: Connection, id: string): Flow {
  const edges = flow.edges.filter((edge) => !(edge.target === connection.target && edge.targetPort === connection.targetPort));
  return { ...flow, edges: [...edges, { id, ...connection }] };
}

export function removeItems(flow: Flow, nodeIds: ReadonlySet<string>, edgeIds: ReadonlySet<string>): Flow {
  return {
    nodes: flow.nodes.filter((node) => !nodeIds.has(node.id)),
    edges: flow.edges.filter((edge) => !edgeIds.has(edge.id) && !nodeIds.has(edge.source) && !nodeIds.has(edge.target)),
  };
}

/** Kahn's algorithm. Nodes that sit on a loop are left out. */
export function topologicalOrder(flow: Flow): FlowNode[] {
  const waiting = new Map(flow.nodes.map((node) => [node.id, 0]));
  const byId = new Map(flow.nodes.map((node) => [node.id, node]));
  const next = new Map<string, string[]>();
  for (const edge of flow.edges) {
    waiting.set(edge.target, (waiting.get(edge.target) ?? 0) + 1);
    next.set(edge.source, [...(next.get(edge.source) ?? []), edge.target]);
  }
  const ready = flow.nodes.filter((node) => waiting.get(node.id) === 0);
  for (let i = 0; i < ready.length; i++) {
    for (const id of next.get(ready[i]!.id) ?? []) {
      const left = waiting.get(id)! - 1;
      waiting.set(id, left);
      const node = byId.get(id);
      if (left === 0 && node) ready.push(node);
    }
  }
  return ready;
}
