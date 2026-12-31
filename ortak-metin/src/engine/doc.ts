/**
 * A text that several people can change at the same time without a server (a sequence CRDT).
 *
 * Every character is a node in a tree and keeps its id for ever. Reading the tree from left to
 * right gives the text. A new character hangs on a neighbour, to its left or right, so its place
 * does not depend on positions that others may have shifted. This is the Fugue algorithm
 * (Weidner & Kleppmann): words typed at the same spot end up next to each other, never mixed.
 */
export interface Id {
  site: string;
  n: number;
}
export type Side = 'l' | 'r';
export interface InsertOp {
  k: 'i';
  id: Id;
  /** null is the start of the text. */
  parent: Id | null;
  side: Side;
  ch: string;
}
export interface DeleteOp {
  k: 'd';
  id: Id;
  target: Id;
}
export type Op = InsertOp | DeleteOp;

/** For each site: how many of its operations are known. */
export type Seen = Record<string, number>;

export interface CharNode {
  id: Id;
  ch: string;
  parent: CharNode | null;
  side: Side;
  left: CharNode[];
  right: CharNode[];
  prev: CharNode | null;
  next: CharNode | null;
  /** Deleted characters stay as markers, because others may still refer to them. */
  deletedBy: Id[];
}

export const keyOf = (id: Id) => `${id.site}:${id.n}`;
export const sameId = (a: Id, b: Id) => a.n === b.n && a.site === b.site;

function compareIds(a: Id, b: Id) {
  if (a.site !== b.site) return a.site < b.site ? -1 : 1;
  return a.n - b.n;
}

export class TextDoc {
  readonly site: string;
  readonly root: CharNode = {
    id: { site: '', n: -1 }, ch: '', parent: null, side: 'r', left: [], right: [], prev: null, next: null, deletedBy: [],
  };
  /** Every operation in the order it was applied here. Always causal: nothing comes before what it refers to. */
  readonly log: Op[] = [];
  private nodes = new Map<string, CharNode>();
  private known = new Map<string, number>();
  private waiting: Op[] = [];
  private cachedText: string | null = '';

  constructor(site: string) {
    this.site = site;
  }

  get text(): string {
    if (this.cachedText === null) {
      let out = '';
      for (const node of this.visible()) out += node.ch;
      this.cachedText = out;
    }
    return this.cachedText;
  }

  /** Operations that arrived before the ones they build on. */
  get waitingCount() {
    return this.waiting.length;
  }

  *all(): Generator<CharNode> {
    for (let node = this.root.next; node; node = node.next) yield node;
  }

  *visible(): Generator<CharNode> {
    for (const node of this.all()) if (!node.deletedBy.length) yield node;
  }

  find(id: Id | null): CharNode | undefined {
    return id ? this.nodes.get(keyOf(id)) : this.root;
  }

  seen(): Seen {
    return Object.fromEntries(this.known);
  }

  opsNotIn(seen: Seen): Op[] {
    return this.log.filter((op) => op.id.n >= (seen[op.id.site] ?? 0));
  }

  countNotIn(seen: Seen): number {
    let count = 0;
    for (const [site, n] of this.known) count += Math.max(0, n - (seen[site] ?? 0));
    return count;
  }

  /** The last visible character before a text position, or the root at the start. */
  nodeBefore(index: number): CharNode {
    let last = this.root;
    let at = 0;
    for (const node of this.visible()) {
      if (at + node.ch.length > index) break;
      at += node.ch.length;
      last = node;
    }
    return last;
  }

  /** The text position right after a character. For a deleted one: the place where it was. */
  indexAfter(node: CharNode): number {
    if (node === this.root) return 0;
    let at = 0;
    for (const other of this.all()) {
      if (!other.deletedBy.length) at += other.ch.length;
      if (other === node) break;
    }
    return at;
  }

  /** Local edit: replace part of the text. Returns the new operations, already applied. */
  replace(from: number, to: number, text: string): Op[] {
    const before = this.nodeBefore(from);
    const doomed: CharNode[] = [];
    let at = from;
    for (let node = before.next; node && at < to; node = node.next) {
      if (node.deletedBy.length) continue;
      doomed.push(node);
      at += node.ch.length;
    }
    return [...this.remove(doomed), ...this.insertAfter(before, text)];
  }

  remove(nodes: CharNode[]): Op[] {
    return nodes.map((node) => this.commit({ k: 'd', id: this.nextId(), target: node.id }));
  }

  insertAfter(before: CharNode, text: string): Op[] {
    const ops: Op[] = [];
    let left = before;
    for (const ch of text) {
      // Something already hangs to the right: go in front of the next character instead.
      const [parent, side]: [CharNode, Side] = left.right.length ? [left.next!, 'l'] : [left, 'r'];
      const id = this.nextId();
      ops.push(this.commit({ k: 'i', id, parent: parent === this.root ? null : parent.id, side, ch }));
      left = this.nodes.get(keyOf(id))!;
    }
    return ops;
  }

  /** Operations from elsewhere, in any order and possibly repeated. Returns those that were new. */
  receive(ops: readonly Op[]): Op[] {
    const applied: Op[] = [];
    let queue = [...this.waiting, ...ops];
    for (;;) {
      const later: Op[] = [];
      const before = applied.length;
      for (const op of queue) {
        const known = this.known.get(op.id.site) ?? 0;
        if (op.id.n < known) continue;
        const needs = op.k === 'i' ? op.parent : op.target;
        if (op.id.n > known || !this.find(needs)) later.push(op);
        else applied.push(this.commit(op));
      }
      queue = later;
      if (!queue.length || applied.length === before) break;
    }
    const unique = new Map(queue.map((op) => [keyOf(op.id), op]));
    this.waiting = [...unique.values()];
    return applied;
  }

  private nextId(): Id {
    return { site: this.site, n: this.known.get(this.site) ?? 0 };
  }

  private commit(op: Op): Op {
    if (op.k === 'i') this.place(op);
    else this.find(op.target)!.deletedBy.push(op.id);
    this.known.set(op.id.site, op.id.n + 1);
    this.log.push(op);
    this.cachedText = null;
    return op;
  }

  private place(op: InsertOp) {
    const parent = this.find(op.parent)!;
    const node: CharNode = {
      id: op.id, ch: op.ch, parent, side: op.side, left: [], right: [], prev: null, next: null, deletedBy: [],
    };
    const siblings = op.side === 'l' ? parent.left : parent.right;
    let slot = siblings.length;
    while (slot > 0 && compareIds(siblings[slot - 1]!.id, op.id) > 0) slot--;

    let before: CharNode;
    const elder = siblings[slot - 1];
    if (elder) {
      before = elder;
      while (before.right.length) before = before.right.at(-1)!;
    } else if (op.side === 'r') {
      before = parent;
    } else {
      let first = parent;
      while (first.left.length) first = first.left[0]!;
      before = first.prev!;
    }
    siblings.splice(slot, 0, node);
    node.prev = before;
    node.next = before.next;
    if (before.next) before.next.prev = node;
    before.next = node;
    this.nodes.set(keyOf(op.id), node);
  }
}
