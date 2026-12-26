import type { Flow, FlowNode } from '../engine/graph';
import { defOf, type NodeType, type Params } from '../engine/nodes';

export const node = (id: string, type: NodeType, params: Params = {}, at = { x: 0, y: 0 }): FlowNode => ({ id, type, label: '', ...at, params: { ...defOf(type).defaults, ...params } });

/** Wires are written as `a > b` or with ports as `a.rest > b.other`. */
export const flowOf = (nodes: FlowNode[], ...wires: string[]): Flow => ({
  nodes,
  edges: wires.map((wire, index) => {
    const [from = '', to = ''] = wire.split(' > ');
    const [source = '', sourcePort = 'out'] = from.split('.');
    const [target = '', targetPort = 'in'] = to.split('.');
    return { id: `e${index + 1}`, source, sourcePort, target, targetPort };
  }),
});
