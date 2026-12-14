import type { ShapeKind } from './shapes';

export type Tool = 'select' | ShapeKind | 'eraser';

export const TOOLS: readonly { id: Tool; label: string; key: string }[] = [
  { id: 'select', label: 'Select & move', key: 'V' },
  { id: 'pen', label: 'Pen', key: 'P' },
  { id: 'line', label: 'Line', key: 'L' },
  { id: 'arrow', label: 'Arrow', key: 'A' },
  { id: 'rect', label: 'Rectangle', key: 'R' },
  { id: 'ellipse', label: 'Ellipse', key: 'O' },
  { id: 'eraser', label: 'Eraser', key: 'E' },
];

export function toolForKey(key: string): Tool | undefined {
  const k = key.toUpperCase();
  return TOOLS.find((t) => t.key === k)?.id;
}
