/** Saving and loading boards: localStorage autosave and JSON files, validated with Zod. */
import { z } from 'zod';
import { COLORS, WIDTHS, type Shape } from './shapes';

const point = z.object({ x: z.number().finite(), y: z.number().finite() });
const base = {
  id: z.string().min(1),
  color: z.enum(COLORS as [string, ...string[]]),
  width: z.union(WIDTHS.map((w) => z.literal(w)) as [z.ZodLiteral<2>, z.ZodLiteral<4>, z.ZodLiteral<8>]),
};
const shapeSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('pen'), points: z.array(point).min(1) }),
  z.object({ ...base, kind: z.enum(['line', 'arrow']), a: point, b: point }),
  z.object({ ...base, kind: z.enum(['rect', 'ellipse']), a: point, b: point, fill: z.boolean() }),
]);
const boardSchema = z.object({ app: z.literal('inkboard'), version: z.literal(1), shapes: z.array(shapeSchema) });

export const STORAGE_KEY = 'inkboard:board';

export function serialize(shapes: readonly Shape[]): string {
  return JSON.stringify({ app: 'inkboard', version: 1, shapes });
}

export type ParseResult = { ok: true; shapes: Shape[] } | { ok: false; error: string };

export function parseBoard(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  const result = boardSchema.safeParse(data);
  if (!result.success) return { ok: false, error: 'This file is not an Inkboard board.' };
  const ids = new Set<string>();
  for (const s of result.data.shapes) {
    if (ids.has(s.id)) return { ok: false, error: 'The board contains duplicate shapes.' };
    ids.add(s.id);
  }
  return { ok: true, shapes: result.data.shapes as Shape[] };
}

export function loadSaved(storage: Storage = localStorage): Shape[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const r = parseBoard(raw);
    return r.ok ? r.shapes : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses to store (private mode, quota). */
export function save(shapes: readonly Shape[], storage: Storage = localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, serialize(shapes));
    return true;
  } catch {
    return false;
  }
}
