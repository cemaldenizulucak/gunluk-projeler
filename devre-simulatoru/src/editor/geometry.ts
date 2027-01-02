import { inputPorts, labelOf, outputPorts, type Design, type Node } from '../engine/circuit';

export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}

export const GRID = 10;
export const snap = (value: number) => Math.round(value / GRID) * GRID;
const gridUp = (value: number) => Math.ceil(value / GRID) * GRID;
const PIN_GAP = 20;
const PART_HEAD = 20;

/** Pin names on a part are short; longer ones are cut. */
export const pinLabel = (name: string) => (name.length > 6 ? `${name.slice(0, 5)}…` : name);

export function nodeSize(design: Design, node: Node): { width: number; height: number } {
  switch (node.kind) {
    case 'output':
      return { width: 40, height: 40 };
    case 'digit':
      return { width: 70, height: 80 };
    case 'part': {
      const ins = inputPorts(design, node);
      const outs = outputPorts(design, node);
      const names = design.circuits[node.part!]!.nodes;
      const longest = (ids: string[]) => Math.max(0, ...ids.map((id) => pinLabel(names.find((inner) => inner.id === id)?.name ?? '').length));
      const title = labelOf(design, node).length * 7 + 20;
      const pins = (longest(ins) + longest(outs)) * 8 + 40;
      return { width: Math.min(200, gridUp(Math.max(80, title, pins))), height: PART_HEAD + Math.max(1, ins.length, outs.length) * PIN_GAP };
    }
    case 'input':
    case 'clock':
    case 'not':
    case 'delay':
      return { width: 60, height: 40 };
    default:
      return { width: 60, height: (node.inputs ?? 2) * PIN_GAP };
  }
}

export const nodeRect = (design: Design, node: Node): Rect => ({ x: node.x, y: node.y, ...nodeSize(design, node) });

/** Place of a pin relative to its node. */
export function pinOffset(design: Design, node: Node, side: 'in' | 'out', port: string): Point {
  const { width, height } = nodeSize(design, node);
  const ports = side === 'in' ? inputPorts(design, node) : outputPorts(design, node);
  const i = Math.max(0, ports.indexOf(port));
  const x = side === 'in' ? 0 : width;
  if (node.kind === 'part') return { x, y: PART_HEAD + PIN_GAP / 2 + i * PIN_GAP };
  if (ports.length <= 1) return { x, y: height / 2 };
  return { x, y: PIN_GAP / 2 + i * PIN_GAP };
}

export function pinPoint(design: Design, node: Node, side: 'in' | 'out', port: string): Point {
  const offset = pinOffset(design, node, side, port);
  return { x: node.x + offset.x, y: node.y + offset.y };
}

export function rectBetween(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

export function boundsOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return { x, y, width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x, height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y };
}

export interface View extends Point {
  zoom: number;
}
export const ZOOM = { min: 0.25, max: 3 };

export const toWorld = (view: View, point: Point): Point => ({ x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom });

export function zoomAt(view: View, point: Point, factor: number): View {
  const zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, view.zoom * factor));
  const world = toWorld(view, point);
  return { zoom, x: point.x - world.x * zoom, y: point.y - world.y * zoom };
}

export function fitView(bounds: Rect | null, screen: { width: number; height: number }): View {
  if (!bounds || screen.width === 0 || screen.height === 0) return { x: 40, y: 40, zoom: 1 };
  const margin = Math.min(44, screen.width * 0.05);
  // The name of the circuit and a line of text lie over the top.
  const top = Math.min(90, screen.height * 0.3);
  const room = { width: screen.width - margin * 2, height: screen.height - margin - top };
  const zoom = Math.min(1.5, Math.max(ZOOM.min, Math.min(room.width / bounds.width, room.height / bounds.height)));
  return { zoom, x: screen.width / 2 - (bounds.x + bounds.width / 2) * zoom, y: top + room.height / 2 - (bounds.y + bounds.height / 2) * zoom };
}
