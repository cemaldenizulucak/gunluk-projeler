import { JsonValue, childPathOf } from './parse';

export type Kind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

/** One visible line of the tree. The tree is a flat list so it can be virtually scrolled. */
export interface Row {
  path: string;
  /** Path of the parent row ('' for the root). */
  parent: string;
  depth: number;
  key: string | number | null;
  kind: Kind;
  /** Short text for the value: the value itself for scalars, "{3}" / "[10]" for containers. */
  preview: string;
  size: number;
  expanded: boolean;
  /** true when the key or value matches the search query. */
  match: boolean;
}

export function kindOf(v: JsonValue): Kind {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v as 'object' | 'string' | 'number' | 'boolean';
}

export function previewOf(v: JsonValue, max = 120): string {
  const k = kindOf(v);
  if (k === 'array') return `[${(v as JsonValue[]).length}]`;
  if (k === 'object') return `{${Object.keys(v as object).length}}`;
  const s = JSON.stringify(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function children(v: JsonValue): [string | number, JsonValue][] {
  if (Array.isArray(v)) return v.map((item, i) => [i, item]);
  if (v !== null && typeof v === 'object') return Object.keys(v).map((k) => [k, v[k]]);
  return [];
}

const isContainer = (v: JsonValue): boolean => v !== null && typeof v === 'object';

/**
 * Flattens the visible part of the tree. Collapsed subtrees are never walked,
 * so a 50 MB document with only the root expanded costs one row per top-level key.
 */
export function flatten(root: JsonValue, expanded: ReadonlySet<string>, matches?: ReadonlySet<string>): Row[] {
  const rows: Row[] = [];
  const stack: { v: JsonValue; path: string; parent: string; key: string | number | null; depth: number }[] = [
    { v: root, path: '$', parent: '', key: null, depth: 0 },
  ];
  while (stack.length) {
    const n = stack.pop()!;
    const container = isContainer(n.v);
    const open = container && expanded.has(n.path);
    const kids = container ? children(n.v) : [];
    rows.push({
      path: n.path,
      parent: n.parent,
      depth: n.depth,
      key: n.key,
      kind: kindOf(n.v),
      preview: previewOf(n.v),
      size: kids.length,
      expanded: open,
      match: matches?.has(n.path) ?? false,
    });
    if (open) {
      for (let i = kids.length - 1; i >= 0; i--) {
        const [key, v] = kids[i];
        stack.push({ v, path: childPathOf(n.path, key), parent: n.path, key, depth: n.depth + 1 });
      }
    }
  }
  return rows;
}

/** Paths of all containers up to `maxDepth` (root is depth 0). */
export function containerPaths(root: JsonValue, maxDepth = Infinity, limit = 50_000): Set<string> {
  const out = new Set<string>();
  const stack: [JsonValue, string, number][] = [[root, '$', 0]];
  while (stack.length && out.size < limit) {
    const [v, path, depth] = stack.pop()!;
    if (!isContainer(v) || depth > maxDepth) continue;
    out.add(path);
    for (const [k, child] of children(v)) stack.push([child, childPathOf(path, k), depth + 1]);
  }
  return out;
}

export interface SearchResult {
  /** Paths whose key or value contains the query. */
  matches: Set<string>;
  /** In document order, for "next / previous match". */
  ordered: string[];
  /** Every ancestor of a match: expand these to reveal all matches. */
  ancestors: Set<string>;
  truncated: boolean;
}

export function search(root: JsonValue, query: string, limit = 5_000): SearchResult {
  const q = query.trim().toLowerCase();
  const res: SearchResult = { matches: new Set(), ordered: [], ancestors: new Set(), truncated: false };
  if (!q) return res;
  const stack: [JsonValue, string, string | number | null, string[]][] = [[root, '$', null, []]];
  while (stack.length) {
    const [v, path, key, chain] = stack.pop()!;
    const keyHit = key !== null && String(key).toLowerCase().includes(q);
    const valueHit = !isContainer(v) && String(v).toLowerCase().includes(q);
    if (keyHit || valueHit) {
      if (res.ordered.length >= limit) {
        res.truncated = true;
        break;
      }
      res.matches.add(path);
      res.ordered.push(path);
      for (const a of chain) res.ancestors.add(a);
    }
    if (isContainer(v)) {
      const kids = children(v);
      const nextChain = [...chain, path];
      for (let i = kids.length - 1; i >= 0; i--) {
        const [k, child] = kids[i];
        stack.push([child, childPathOf(path, k), k, nextChain]);
      }
    }
  }
  return res;
}

/** Reads the value at a JSONPath produced by `childPathOf`. */
export function valueAt(root: JsonValue, path: string): JsonValue | undefined {
  if (path === '$') return root;
  const re = /\.([A-Za-z_$][A-Za-z0-9_$]*)|\[(\d+)\]|\[("(?:[^"\\]|\\.)*")\]/g;
  let cur: JsonValue | undefined = root;
  let m: RegExpExecArray | null;
  re.lastIndex = 1;
  while ((m = re.exec(path)) && cur !== undefined) {
    const key: string | number = m[1] ?? (m[2] !== undefined ? Number(m[2]) : (JSON.parse(m[3]) as string));
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = Array.isArray(cur)
      ? typeof key === 'number' ? cur[key] : undefined
      : Object.prototype.hasOwnProperty.call(cur, key) ? (cur as Record<string, JsonValue>)[key] : undefined;
  }
  return cur;
}

/** The same location as a JavaScript accessor, e.g. `data.users[0]["first name"]`. */
export function toJsAccessor(path: string, root = 'data'): string {
  return root + path.slice(1);
}
