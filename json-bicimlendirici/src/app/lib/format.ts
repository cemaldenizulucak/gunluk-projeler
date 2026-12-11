import { JsonValue } from './parse';

export type Indent = 2 | 4 | 'tab';

export function sortKeysDeep(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === 'object') {
    const out: { [key: string]: JsonValue } = {};
    for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
      Object.defineProperty(out, key, {
        value: sortKeysDeep(value[key]),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}

export function beautify(value: JsonValue, indent: Indent = 2, sortKeys = false): string {
  const v = sortKeys ? sortKeysDeep(value) : value;
  return JSON.stringify(v, null, indent === 'tab' ? '\t' : indent);
}

export function minify(value: JsonValue, sortKeys = false): string {
  return JSON.stringify(sortKeys ? sortKeysDeep(value) : value);
}

export function byteSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export interface JsonStats {
  objects: number;
  arrays: number;
  keys: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
  maxDepth: number;
}

export function stats(root: JsonValue): JsonStats {
  const s: JsonStats = { objects: 0, arrays: 0, keys: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, maxDepth: 0 };
  // Iterative walk: deeply nested input must not overflow the call stack.
  const stack: [JsonValue, number][] = [[root, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop()!;
    if (depth > s.maxDepth) s.maxDepth = depth;
    if (Array.isArray(v)) {
      s.arrays++;
      for (const item of v) stack.push([item, depth + 1]);
    } else if (v === null) s.nulls++;
    else if (typeof v === 'object') {
      s.objects++;
      for (const k of Object.keys(v)) {
        s.keys++;
        stack.push([v[k], depth + 1]);
      }
    } else if (typeof v === 'string') s.strings++;
    else if (typeof v === 'number') s.numbers++;
    else s.booleans++;
  }
  return s;
}
