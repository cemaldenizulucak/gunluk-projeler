import { describe, expect, it } from 'vitest';
import {
  bounds,
  constrain,
  distToSegment,
  hitTest,
  isDegenerate,
  normalizeBox,
  sceneBounds,
  shapeLabel,
  simplify,
  topmostAt,
  translate,
  type BoxShape,
  type LineShape,
  type Shape,
} from './shapes';

const rect = (id: string, fill = false): BoxShape => ({ id, kind: 'rect', color: 'ink', width: 2, a: { x: 100, y: 100 }, b: { x: 0, y: 0 }, fill });
const line: LineShape = { id: 'l', kind: 'line', color: 'red', width: 4, a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };

describe('geometry', () => {
  it('normalizes boxes dragged in any direction', () => {
    expect(normalizeBox({ x: 10, y: 50 }, { x: 0, y: 20 })).toEqual({ x: 0, y: 20, w: 10, h: 30 });
  });

  it('measures distance to a segment, including past its ends', () => {
    expect(distToSegment({ x: 50, y: 5 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(5);
    expect(distToSegment({ x: 103, y: 4 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(5);
    expect(distToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
  });

  it('constrains boxes to squares and lines to 45° steps', () => {
    expect(constrain('rect', { x: 0, y: 0 }, { x: 30, y: -10 })).toEqual({ x: 30, y: -30 });
    const p = constrain('line', { x: 0, y: 0 }, { x: 100, y: 8 });
    expect(p.y).toBeCloseTo(0);
    expect(p.x).toBeCloseTo(100.32, 1);
    const d = constrain('arrow', { x: 0, y: 0 }, { x: 50, y: 45 });
    expect(d.x).toBeCloseTo(d.y);
    expect(constrain('pen', { x: 0, y: 0 }, { x: 3, y: 9 })).toEqual({ x: 3, y: 9 });
  });

  it('computes bounds for freehand strokes and the whole scene', () => {
    const pen: Shape = { id: 'p', kind: 'pen', color: 'ink', width: 4, points: [{ x: 5, y: 9 }, { x: 20, y: 1 }, { x: 12, y: 30 }] };
    expect(bounds(pen)).toEqual({ x: 5, y: 1, w: 15, h: 29 });
    expect(sceneBounds([])).toBeNull();
    expect(sceneBounds([pen, line], 10)).toEqual({ x: -12, y: -12, w: 124, h: 54 });
  });

  it('translates every kind of shape', () => {
    expect(translate(line, 5, -5)).toMatchObject({ a: { x: 5, y: -5 }, b: { x: 105, y: -5 } });
    const pen: Shape = { id: 'p', kind: 'pen', color: 'ink', width: 2, points: [{ x: 1, y: 1 }] };
    expect(translate(pen, 1, 2)).toMatchObject({ points: [{ x: 2, y: 3 }] });
  });
});

describe('hit testing', () => {
  it('hits a line near its stroke only', () => {
    expect(hitTest(line, { x: 50, y: 6 })).toBe(true);
    expect(hitTest(line, { x: 50, y: 20 })).toBe(false);
  });

  it('hits the outline of an empty rectangle but not its middle', () => {
    expect(hitTest(rect('r'), { x: 50, y: 2 })).toBe(true);
    expect(hitTest(rect('r'), { x: 50, y: 50 })).toBe(false);
    expect(hitTest(rect('r', true), { x: 50, y: 50 })).toBe(true);
  });

  it('hits an ellipse outline, and its inside when filled', () => {
    const e: Shape = { id: 'e', kind: 'ellipse', color: 'ink', width: 2, a: { x: 0, y: 0 }, b: { x: 200, y: 100 }, fill: false };
    expect(hitTest(e, { x: 200, y: 50 })).toBe(true);
    expect(hitTest(e, { x: 100, y: 3 })).toBe(true);
    expect(hitTest(e, { x: 100, y: 50 })).toBe(false);
    expect(hitTest({ ...e, fill: true }, { x: 100, y: 50 })).toBe(true);
    expect(hitTest(e, { x: 5, y: 5 })).toBe(false);
  });

  it('hits freehand strokes, including single dots', () => {
    const pen: Shape = { id: 'p', kind: 'pen', color: 'ink', width: 4, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 0 }] };
    expect(hitTest(pen, { x: 15, y: 7 })).toBe(true);
    expect(hitTest(pen, { x: 10, y: -5 })).toBe(false);
    expect(hitTest({ ...pen, points: [{ x: 0, y: 0 }] }, { x: 3, y: 3 })).toBe(true);
  });

  it('returns the topmost (last drawn) shape under the pointer', () => {
    const shapes = [rect('below', true), rect('above', true)];
    expect(topmostAt(shapes, { x: 50, y: 50 })?.id).toBe('above');
    expect(topmostAt(shapes, { x: 500, y: 500 })).toBeUndefined();
  });
});

describe('cleanup', () => {
  it('flags accidental clicks with box and line tools', () => {
    expect(isDegenerate({ ...line, b: { x: 1, y: 1 } })).toBe(true);
    expect(isDegenerate(line)).toBe(false);
    expect(isDegenerate({ ...rect('r'), b: { x: 98, y: 50 } })).toBe(true);
    expect(isDegenerate({ id: 'p', kind: 'pen', color: 'ink', width: 2, points: [{ x: 0, y: 0 }] })).toBe(false);
  });

  it('simplifies a freehand stroke without losing corners', () => {
    const pts = [
      ...Array.from({ length: 11 }, (_, i) => ({ x: i * 10, y: i % 2 ? 0.2 : 0 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 100, y: (i + 1) * 10 })),
    ];
    const out = simplify(pts);
    expect(out).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]);
    expect(simplify([{ x: 1, y: 1 }])).toEqual([{ x: 1, y: 1 }]);
  });

  it('labels shapes for the shape list', () => {
    expect(shapeLabel(rect('r'))).toBe('Rectangle 100×100');
    expect(shapeLabel(line)).toBe('Line');
  });
});
