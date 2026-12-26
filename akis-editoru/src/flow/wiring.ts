import { accepts, checkConnection, inputPort, outputPort, type Connection, type Flow } from '../engine/graph';
import { defOf, NODE_TYPES, type NodeType } from '../engine/nodes';
import type { PortRef } from '../state/store';
import { nodeRect, portPoint, type Point } from './geometry';

export type Target = { connection: Connection; ok: true } | { connection: Connection; ok: false; reason: string };

export const connectionBetween = (from: PortRef, to: { node: string; port: string }): Connection =>
  from.side === 'out' ? { source: from.node, sourcePort: from.port, target: to.node, targetPort: to.port } : { source: to.node, sourcePort: to.port, target: from.node, targetPort: from.port };

/** Ports that the wire may end on, as `node/port` keys. */
export function openPorts(flow: Flow, from: PortRef): Set<string> {
  const open = new Set<string>();
  for (const node of flow.nodes) {
    const def = defOf(node.type);
    for (const port of from.side === 'out' ? def.inputs : def.outputs) {
      if (checkConnection(flow, connectionBetween(from, { node: node.id, port: port.id })).ok) open.add(`${node.id}/${port.id}`);
    }
  }
  return open;
}

/**
 * What a dragged wire would connect to at this point: the nearest port within reach, or, when the pointer is
 * on the body of a node, the first port there that fits (free ones first). Large targets help on touch screens.
 */
export function findTarget(flow: Flow, from: PortRef, point: Point, reach: number): Target | null {
  const side = from.side === 'out' ? 'in' : 'out';
  let nearest: { node: string; port: string } | null = null;
  let distance = reach;
  for (const node of flow.nodes) {
    const def = defOf(node.type);
    for (const port of side === 'in' ? def.inputs : def.outputs) {
      const at = portPoint(node, side, port.id);
      const away = Math.hypot(at.x - point.x, at.y - point.y);
      if (away <= distance) [nearest, distance] = [{ node: node.id, port: port.id }, away];
    }
  }
  if (nearest) return judge(flow, connectionBetween(from, nearest));

  const under = flow.nodes.findLast((node) => {
    const rect = nodeRect(node);
    return node.id !== from.node && point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
  });
  if (!under) return null;
  const ports = side === 'in' ? defOf(under.type).inputs : defOf(under.type).outputs;
  const targets = ports.map((port) => judge(flow, connectionBetween(from, { node: under.id, port: port.id })));
  const isFree = ({ connection }: Target) => !flow.edges.some((edge) => edge.target === connection.target && edge.targetPort === connection.targetPort);
  return targets.find((target) => target.ok && isFree(target)) ?? targets.find((target) => target.ok) ?? targets[0] ?? null;
}

function judge(flow: Flow, connection: Connection): Target {
  const check = checkConnection(flow, connection);
  return check.ok ? { connection, ok: true } : { connection, ok: false, reason: check.reason };
}

/** Node types that could be added at the free end of a wire. */
export function typesFor(flow: Flow, port: PortRef): NodeType[] {
  const node = flow.nodes.find((candidate) => candidate.id === port.node);
  if (!node) return [];
  const type = (port.side === 'out' ? outputPort(node, port.port) : inputPort(node, port.port))?.type;
  if (!type) return [];
  return NODE_TYPES.filter((candidate) => {
    const def = defOf(candidate);
    return port.side === 'out' ? def.inputs.some((input) => accepts(input.type, type)) : def.outputs.some((output) => accepts(type, output.type));
  });
}
