import { findNode, wireKey, type Circuit, type Design, type Wire } from '../engine/circuit';
import { GRID, nodeRect, pinPoint, type Point, type Rect } from './geometry';

export interface Route {
  key: string;
  wire: Wire;
  points: Point[];
}

interface Segment {
  a: Point;
  b: Point;
  net: string;
}

const netOf = (wire: Wire) => `${wire.from.node}:${wire.from.port}`;
const COST = { node: 400, near: 40, overlap: 150, crossing: 12, bend: 8, shared: 0.6 };

/**
 * Right-angled wires. Each wire tries a few simple shapes and keeps the cheapest:
 * it costs to run over a node, on top of another signal or across one, and it pays to follow a wire of the same signal.
 */
export function routeWires(design: Design, circuit: Circuit): Route[] {
  const nodes = circuit.nodes.map((node) => ({ id: node.id, rect: nodeRect(design, node) }));
  const jobs = circuit.wires.flatMap((wire) => {
    const source = findNode(circuit, wire.from.node);
    const target = findNode(circuit, wire.to.node);
    if (!source || !target) return [];
    const from = pinPoint(design, source, 'out', wire.from.port);
    const to = pinPoint(design, target, 'in', wire.to.port);
    return [{ wire, from, to, length: Math.abs(from.x - to.x) + Math.abs(from.y - to.y) }];
  });
  // Short wires have the least choice, so they go first.
  jobs.sort((a, b) => a.length - b.length);

  // The last bit before a pin has no alternative, so it is reserved before anything else is placed.
  const placed: Segment[] = jobs.flatMap(({ wire, from, to }) => [
    { a: from, b: { x: from.x + GRID, y: from.y }, net: netOf(wire) },
    { a: { x: to.x - GRID, y: to.y }, b: to, net: netOf(wire) },
  ]);
  const routes = new Map<string, Route>();
  for (const { wire, from, to } of jobs) {
    const net = netOf(wire);
    const rects = nodes.map(({ rect }) => rect);
    let best: { points: Point[]; cost: number } | null = null;
    const attempt = (points: Point[]) => {
      const cost = costOf(points, net, rects, placed, best?.cost ?? Infinity);
      if (!best || cost < best.cost) best = { points, cost };
    };
    if (to.x - from.x >= GRID * 2) {
      if (from.y === to.y) attempt([from, to]);
      const middle = (from.x + to.x) / 2;
      for (const x of slots(from.x + GRID, to.x - GRID, 40, middle)) attempt([from, { x, y: from.y }, { x, y: to.y }, to]);
    }
    if (!best || (best as { cost: number }).cost >= COST.overlap) {
      for (const y of detours(from, to, rects))
        for (let out = 1; out <= 4; out++)
          for (let into = 1; into <= 4; into++) {
            const x1 = from.x + out * GRID;
            const x2 = to.x - into * GRID;
            attempt([from, { x: x1, y: from.y }, { x: x1, y }, { x: x2, y }, { x: x2, y: to.y }, to]);
          }
    }
    const points = simplify(best!.points);
    for (let i = 1; i < points.length; i++) placed.push({ a: points[i - 1]!, b: points[i]!, net });
    const key = wireKey(wire);
    routes.set(key, { key, wire, points });
  }
  return circuit.wires.flatMap((wire) => routes.get(wireKey(wire)) ?? []);
}

/** Grid positions in a range, closest to the middle first. */
function slots(from: number, to: number, max: number, middle: number): number[] {
  const all: number[] = [];
  for (let x = Math.ceil(from / GRID) * GRID; x <= to; x += GRID) all.push(x);
  return all.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle)).slice(0, max);
}

/** Heights just above and below the nodes that a wire may have to go around. */
function detours(from: Point, to: Point, rects: readonly Rect[]): number[] {
  const left = Math.min(from.x, to.x) - 50;
  const right = Math.max(from.x, to.x) + 50;
  const heights = new Set<number>([from.y, to.y]);
  for (const rect of rects) {
    if (rect.x > right || rect.x + rect.width < left) continue;
    for (const gap of [1, 2, 3]) heights.add(rect.y - gap * GRID).add(rect.y + rect.height + gap * GRID);
  }
  const middle = (from.y + to.y) / 2;
  return [...heights].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle)).slice(0, 30);
}

function costOf(points: readonly Point[], net: string, rects: readonly Rect[], placed: readonly Segment[], limit: number): number {
  let cost = (points.length - 2) * COST.bend;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (length === 0) continue;
    cost += length * 0.5;
    for (const rect of rects) {
      if (cuts(a, b, rect)) cost += COST.node;
      // Running along the edge of a node is hard to read.
      else if (cuts(a, b, { x: rect.x - 2, y: rect.y - 2, width: rect.width + 4, height: rect.height + 4 })) cost += COST.near;
    }
    for (const other of placed) {
      const shared = sharedLength(a, b, other);
      if (other.net === net) cost -= shared * 0.5 * COST.shared;
      else if (shared > 0) cost += COST.overlap + shared;
      else if (crosses(a, b, other)) cost += COST.crossing;
    }
    // The discount for shared stretches is never more than what the rest of the path costs.
    if (cost > limit + 200) return cost;
  }
  return cost;
}

const range = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);

/** Touching the edge of a node is fine, because that is where its pins are. */
function cuts(a: Point, b: Point, rect: Rect): boolean {
  const [x1, x2] = range(a.x, b.x);
  const [y1, y2] = range(a.y, b.y);
  return x1 < rect.x + rect.width && x2 > rect.x && y1 < rect.y + rect.height && y2 > rect.y;
}

function sharedLength(a: Point, b: Point, other: Segment): number {
  const flat = a.y === b.y;
  const otherFlat = other.a.y === other.b.y;
  if (flat !== otherFlat || (flat ? a.y !== other.a.y : a.x !== other.a.x)) return 0;
  const [from, to] = flat ? range(a.x, b.x) : range(a.y, b.y);
  const [start, end] = flat ? range(other.a.x, other.b.x) : range(other.a.y, other.b.y);
  // Two corners of different signals in one spot look connected, so touching counts as well.
  return Math.max(0, Math.min(to, end) - Math.max(from, start) + 1);
}

function crosses(a: Point, b: Point, other: Segment): boolean {
  const flat = a.y === b.y;
  if (flat === (other.a.y === other.b.y)) return false;
  const [h, v] = flat ? [{ a, b }, other] : [other, { a, b }];
  const [x1, x2] = range(h.a.x, h.b.x);
  const [y1, y2] = range(v.a.y, v.b.y);
  return v.a.x >= x1 && v.a.x <= x2 && h.a.y >= y1 && h.a.y <= y2;
}

/** Drops points that do not change the direction. */
export function simplify(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept.at(-1);
    const before = kept.at(-2);
    if (last && last.x === point.x && last.y === point.y) continue;
    if (last && before && ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))) kept.pop();
    kept.push(point);
  }
  return kept;
}

/** Dots where a wire leaves another wire of the same signal. */
export function junctions(routes: readonly Route[]): { point: Point; net: string; key: string }[] {
  const arms = new Map<string, { point: Point; net: string; key: string; directions: Set<string> }>();
  const visit = (point: Point, net: string, key: string, towards: Point) => {
    const id = `${net}@${point.x},${point.y}`;
    const entry = arms.get(id) ?? { point, net, key, directions: new Set<string>() };
    entry.directions.add(`${Math.sign(towards.x - point.x)},${Math.sign(towards.y - point.y)}`);
    arms.set(id, entry);
  };
  const corners = new Map<string, Point[]>();
  for (const route of routes) {
    const net = netOf(route.wire);
    corners.set(net, [...(corners.get(net) ?? []), ...route.points]);
  }
  for (const { wire, key, points } of routes) {
    const net = netOf(wire);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      visit(a, net, key, b);
      visit(b, net, key, a);
      // A corner of one branch in the middle of another one.
      for (const corner of corners.get(net)!) {
        const inside =
          a.y === b.y ? corner.y === a.y && corner.x > Math.min(a.x, b.x) && corner.x < Math.max(a.x, b.x) : corner.x === a.x && corner.y > Math.min(a.y, b.y) && corner.y < Math.max(a.y, b.y);
        if (inside) {
          visit(corner, net, key, a);
          visit(corner, net, key, b);
        }
      }
    }
  }
  return [...arms.values()].filter((entry) => entry.directions.size >= 3);
}

/** Path with slightly rounded corners. */
export function routePath(points: readonly Point[], radius = 4): string {
  const [first] = points;
  if (!first) return '';
  let path = `M${first.x} ${first.y}`;
  for (let i = 1; i < points.length; i++) {
    const point = points[i]!;
    const next = points[i + 1];
    if (!next) {
      path += `L${point.x} ${point.y}`;
      continue;
    }
    const before = points[i - 1]!;
    const enter = towards(point, before, radius);
    const leave = towards(point, next, radius);
    path += `L${enter.x} ${enter.y}Q${point.x} ${point.y} ${leave.x} ${leave.y}`;
  }
  return path;
}

function towards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const share = Math.min(distance, length / 2) / length;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}
