/** Geometry and hit-testing for whiteboard shapes. Pure functions, no DOM. */

export type Point = { x: number; y: number };

export type ColorToken = 'ink' | 'red' | 'orange' | 'green' | 'blue' | 'violet';
export const COLORS: readonly ColorToken[] = ['ink', 'red', 'orange', 'green', 'blue', 'violet'];

export type StrokeWidth = 2 | 4 | 8;
export const WIDTHS: readonly StrokeWidth[] = [2, 4, 8];

interface Base {
  id: string;
  color: ColorToken;
  width: StrokeWidth;
}
export type PenShape = Base & { kind: 'pen'; points: Point[] };
export type LineShape = Base & { kind: 'line' | 'arrow'; a: Point; b: Point };
export type BoxShape = Base & { kind: 'rect' | 'ellipse'; a: Point; b: Point; fill: boolean };
export type Shape = PenShape | LineShape | BoxShape;
export type ShapeKind = Shape['kind'];

export type Rect = { x: number; y: number; w: number; h: number };

let counter = 0;
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  counter += 1;
  return `s${Date.now().toString(36)}${counter}`;
}

/** Turns two corner points (dragged in any direction) into a rect with positive size. */
export function normalizeBox(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

/** Holding Shift: boxes become squares/circles, lines snap to 45° steps. */
export function constrain(kind: ShapeKind, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (kind === 'rect' || kind === 'ellipse') {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return { x: a.x + Math.sign(dx || 1) * size, y: a.y + Math.sign(dy || 1) * size };
  }
  if (kind === 'line' || kind === 'arrow') {
    const len = Math.hypot(dx, dy);
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    return { x: round2(a.x + Math.cos(angle) * len), y: round2(a.y + Math.sin(angle) * len) };
  }
  return b;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function bounds(s: Shape): Rect {
  if (s.kind === 'pen') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of s.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  return normalizeBox(s.a, s.b);
}

/** Bounding box of everything on the board, grown by `pad` and half the stroke width. Null when empty. */
export function sceneBounds(shapes: readonly Shape[], pad = 0): Rect | null {
  if (shapes.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) {
    const b = bounds(s);
    const half = s.width / 2;
    minX = Math.min(minX, b.x - half);
    minY = Math.min(minY, b.y - half);
    maxX = Math.max(maxX, b.x + b.w + half);
    maxY = Math.max(maxY, b.y + b.h + half);
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** True if point `p` touches the shape's stroke (or its inside, for filled boxes). */
export function hitTest(s: Shape, p: Point, tolerance = 6): boolean {
  const tol = tolerance + s.width / 2;
  switch (s.kind) {
    case 'pen': {
      const pts = s.points;
      if (pts.length === 1) return Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y) <= tol;
      for (let i = 1; i < pts.length; i++) if (distToSegment(p, pts[i - 1]!, pts[i]!) <= tol) return true;
      return false;
    }
    case 'line':
    case 'arrow':
      return distToSegment(p, s.a, s.b) <= tol;
    case 'rect': {
      const r = normalizeBox(s.a, s.b);
      const inside = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
      if (s.fill && inside) return true;
      const c = [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ] as const;
      return c.some((pt, i) => distToSegment(p, pt, c[(i + 1) % 4]!) <= tol);
    }
    case 'ellipse': {
      const r = normalizeBox(s.a, s.b);
      const rx = r.w / 2;
      const ry = r.h / 2;
      const cx = r.x + rx;
      const cy = r.y + ry;
      if (rx < 1 || ry < 1) return distToSegment(p, s.a, s.b) <= tol;
      const d = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
      if (s.fill && d <= 1) return true;
      // Approximate distance to the outline by scaling the radial error by the smaller radius.
      return Math.abs(d - 1) * Math.min(rx, ry) <= tol;
    }
  }
}

/** The topmost shape under the point (last drawn wins), or undefined. */
export function topmostAt(shapes: readonly Shape[], p: Point, tolerance = 6): Shape | undefined {
  for (let i = shapes.length - 1; i >= 0; i--) if (hitTest(shapes[i]!, p, tolerance)) return shapes[i];
  return undefined;
}

export function translate<S extends Shape>(s: S, dx: number, dy: number): S {
  if (s.kind === 'pen') return { ...s, points: s.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  return { ...s, a: { x: s.a.x + dx, y: s.a.y + dy }, b: { x: s.b.x + dx, y: s.b.y + dy } };
}

/** Too small to be intentional (a click with the line/box tools). Pen dots are kept. */
export function isDegenerate(s: Shape): boolean {
  if (s.kind === 'pen') return s.points.length === 0;
  const b = normalizeBox(s.a, s.b);
  if (s.kind === 'line' || s.kind === 'arrow') return Math.hypot(b.w, b.h) < 3;
  return b.w < 3 || b.h < 3;
}

/** Ramer–Douglas–Peucker: drops pen points that don't change the line's shape by more than `epsilon`. */
export function simplify(points: readonly Point[], epsilon = 0.75): Point[] {
  if (points.length < 3) return [...points];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i]!, first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist <= epsilon) return [first, last];
  const left = simplify(points.slice(0, index + 1), epsilon);
  const right = simplify(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

const KIND_LABEL: Record<ShapeKind, string> = {
  pen: 'Freehand',
  line: 'Line',
  arrow: 'Arrow',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
};

export function shapeLabel(s: Shape): string {
  const b = bounds(s);
  const size = s.kind === 'pen' || s.kind === 'line' || s.kind === 'arrow' ? '' : ` ${Math.round(b.w)}×${Math.round(b.h)}`;
  return `${KIND_LABEL[s.kind]}${size}`;
}
