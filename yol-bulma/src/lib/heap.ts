/**
 * Binary min-heap keyed by (priority, tie). Lower tie wins when priorities are equal,
 * which lets A* prefer nodes closer to the goal and keeps runs deterministic.
 */
export class MinHeap {
  private items: { p: number; t: number; v: number; seq: number }[] = [];
  private seq = 0;

  get size() {
    return this.items.length;
  }

  push(value: number, priority: number, tie = 0) {
    const a = this.items;
    a.push({ p: priority, t: tie, v: value, seq: this.seq++ });
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number | undefined {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(l, m)) m = l;
        if (r < a.length && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top.v;
  }

  private less(i: number, j: number) {
    const a = this.items[i]!;
    const b = this.items[j]!;
    if (a.p !== b.p) return a.p < b.p;
    if (a.t !== b.t) return a.t < b.t;
    return a.seq < b.seq;
  }

  private swap(i: number, j: number) {
    const a = this.items;
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
}
