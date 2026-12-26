import type { Point, Rect } from './geometry';

/** Screen = world × zoom + offset. */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2;
const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

export const toWorld = (view: Viewport, point: Point): Point => ({ x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom });

/** Zooms so that the world point under `anchor` stays under it. */
export function zoomAt(view: Viewport, anchor: Point, factor: number): Viewport {
  const zoom = clampZoom(view.zoom * factor);
  const world = toWorld(view, anchor);
  return { zoom, x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom };
}

/** Two-finger gesture: the world points under both fingers follow them. */
export function pinch(view: Viewport, before: [Point, Point], after: [Point, Point]): Viewport {
  const middle = ([a, b]: [Point, Point]): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const spread = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
  const from = middle(before);
  const to = middle(after);
  const zoomed = zoomAt(view, from, spread(after) / spread(before));
  return { ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y };
}

export function fitView(bounds: Rect | null, screen: { width: number; height: number }, padding = 32, minZoom = MIN_ZOOM): Viewport {
  if (!bounds || screen.width === 0 || screen.height === 0) return { x: screen.width / 2, y: screen.height / 3, zoom: 1 };
  const zoom = Math.max(minZoom, Math.min(1, (screen.width - padding * 2) / bounds.width, (screen.height - padding * 2) / bounds.height));
  // When `minZoom` makes the content larger than the screen, show its start instead of its middle.
  const x = Math.max(0, bounds.width * zoom + padding * 2 - screen.width) / 2;
  return { zoom, x: (screen.width - bounds.width * zoom) / 2 - bounds.x * zoom + x, y: (screen.height - bounds.height * zoom) / 2 - bounds.y * zoom };
}

/** Moves the view just enough to bring a rectangle onto the screen. */
export function revealRect(view: Viewport, rect: Rect, screen: { width: number; height: number }, padding = 16): Viewport {
  const shift = (start: number, size: number, available: number) => {
    if (start < padding || size > available - padding * 2) return padding - start;
    return Math.min(0, available - padding - start - size);
  };
  const dx = shift(rect.x * view.zoom + view.x, rect.width * view.zoom, screen.width);
  const dy = shift(rect.y * view.zoom + view.y, rect.height * view.zoom, screen.height);
  return dx === 0 && dy === 0 ? view : { ...view, x: view.x + dx, y: view.y + dy };
}
