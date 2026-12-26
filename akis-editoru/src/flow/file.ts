import { checkConnection, connect, type Flow, type FlowNode } from '../engine/graph';
import { defOf, isNodeType, type Params } from '../engine/nodes';

const APP = 'millrace';
const VERSION = 1;
const MAX_NODES = 500;

export const toFile = (flow: Flow): string => JSON.stringify({ app: APP, version: VERSION, ...flow }, null, 2);

export class FileError extends Error {}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads a flow from untrusted text. Settings that do not fit fall back to their defaults; broken wires are an error. */
export function fromFile(source: string): Flow {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new FileError('This file is not valid JSON.');
  }
  if (!isObject(data) || data.app !== APP || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new FileError('This is not a Millrace flow.');
  if (data.version !== VERSION) throw new FileError('This flow was saved by a newer version.');
  if (data.nodes.length > MAX_NODES) throw new FileError(`This flow has more than ${MAX_NODES} nodes.`);

  let flow: Flow = { nodes: [], edges: [] };
  for (const raw of data.nodes as unknown[]) {
    const node = readNode(raw);
    if (flow.nodes.some((other) => other.id === node.id)) throw new FileError(`The node id “${node.id}” is used twice.`);
    flow.nodes.push(node);
  }
  for (const raw of data.edges as unknown[]) {
    if (!isObject(raw)) throw new FileError('A wire in this file is damaged.');
    const connection = { source: String(raw.source), sourcePort: String(raw.sourcePort), target: String(raw.target), targetPort: String(raw.targetPort) };
    const check = checkConnection(flow, connection);
    if (!check.ok) throw new FileError(`A wire in this file is not allowed: ${check.reason}.`);
    flow = connect(flow, connection, `e${flow.edges.length + 1}`);
  }
  return flow;
}

function readNode(raw: unknown): FlowNode {
  if (!isObject(raw) || typeof raw.id !== 'string') throw new FileError('A node in this file is damaged.');
  if (!isNodeType(raw.type)) throw new FileError(`This version does not know the node type “${String(raw.type)}”.`);
  const { x, y } = raw;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) throw new FileError(`The node “${raw.id}” has no position.`);
  return { id: raw.id, type: raw.type, label: typeof raw.label === 'string' ? raw.label.slice(0, 60) : '', x, y, params: readParams(raw.type, raw.params) };
}

function readParams(type: FlowNode['type'], raw: unknown): Params {
  const { defaults, fields } = defOf(type);
  const params: Params = { ...defaults };
  if (!isObject(raw)) return params;
  for (const field of fields) {
    const value = raw[field.id];
    if (field.kind === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) params[field.id] = value;
    } else if (field.kind === 'select') {
      if (field.options.some(([option]) => option === value)) params[field.id] = value as string;
    } else if (typeof value === 'string') params[field.id] = value;
  }
  return params;
}
