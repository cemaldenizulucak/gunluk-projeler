import type { Flow, FlowNode } from '../engine/graph';
import { defOf } from '../engine/nodes';

export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}

export const GRID = 8;
export const HEADER = 32;
export const PORT_ROW = 22;
export const SUMMARY = 24;
export const FOOTER = 26;
const WIDTH = 208;

/**
 * The size of a node follows from its type alone. Nothing is measured in the DOM, so wires, layout,
 * selection and SVG export all agree and can be tested without a browser.
 */
export function nodeSize({ type }: Pick<FlowNode, 'type'>): { width: number; height: number } {
  const def = defOf(type);
  return { width: def.view?.width ?? WIDTH, height: viewTop(type) + (def.view?.height ?? 0) + FOOTER };
}

export const portRows = (type: FlowNode['type']): number => Math.max(defOf(type).inputs.length, defOf(type).outputs.length);
export const summaryTop = (type: FlowNode['type']): number => HEADER + 6 + portRows(type) * PORT_ROW;
export const hasSummary = (type: FlowNode['type']): boolean => defOf(type).summary(defOf(type).defaults) !== '';
export const viewTop = (type: FlowNode['type']): number => summaryTop(type) + (hasSummary(type) ? SUMMARY : 0);

export const nodeRect = (node: FlowNode): Rect => ({ x: node.x, y: node.y, ...nodeSize(node) });

export function portPoint(node: FlowNode, side: 'in' | 'out', port: string): Point {
  const def = defOf(node.type);
  const row = Math.max(0, (side === 'in' ? def.inputs : def.outputs).findIndex((candidate) => candidate.id === port));
  return { x: node.x + (side === 'in' ? 0 : nodeSize(node).width), y: node.y + HEADER + 6 + (row + 0.5) * PORT_ROW };
}

/** Control points of a wire. Wires that run backwards get longer handles, so they loop around instead of folding. */
export function wireCurve(from: Point, to: Point): [Point, Point, Point, Point] {
  const dx = to.x - from.x;
  const reach = dx >= 0 ? Math.max(28, dx / 2) : Math.min(180, 48 - dx / 2);
  return [from, { x: from.x + reach, y: from.y }, { x: to.x - reach, y: to.y }, to];
}

export function wirePath(from: Point, to: Point): string {
  const [a, b, c, d] = wireCurve(from, to);
  return `M${a.x} ${a.y}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`;
}

export function wireMiddle(from: Point, to: Point): Point {
  const [a, b, c, d] = wireCurve(from, to);
  return { x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8, y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8 };
}

export function boundsOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return { x, y, width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x, height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y };
}

export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
export const rectBetween = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
export const snap = (value: number): number => Math.round(value / GRID) * GRID;

/** Moves a wished position down until the new node covers no other node. */
export function freeSpot(flow: Flow, type: FlowNode['type'], wish: Point): Point {
  const size = nodeSize({ type });
  const spot = { x: snap(wish.x), y: snap(wish.y) };
  for (;;) {
    const hit = flow.nodes.map(nodeRect).find((rect) => overlaps(rect, { ...spot, ...size }));
    if (!hit) return spot;
    spot.y = snap(hit.y + hit.height + 3 * GRID);
  }
}
