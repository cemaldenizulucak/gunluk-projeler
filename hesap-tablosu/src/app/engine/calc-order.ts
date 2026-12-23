export interface CalcOrder {
  /** Keys so that everything a cell depends on comes before it. */
  order: number[];
  /** Keys that depend on themselves, directly or through other cells. */
  cyclic: Set<number>;
}

/**
 * Tarjan's strongly connected components over "cell → cells it reads".
 *
 * One pass answers both questions a spreadsheet has: components come out with dependencies first,
 * which is the calculation order, and a component with more than one cell is a circular reference.
 * It keeps its own stack instead of recursing, so a 5,000-cell chain cannot overflow the call stack.
 */
export function calcOrder(
  keys: Iterable<number>,
  precedents: (key: number) => number[],
): CalcOrder {
  const index = new Map<number, number>();
  const low = new Map<number, number>();
  const open = new Set<number>();
  const component: number[] = [];
  const order: number[] = [];
  const cyclic = new Set<number>();

  const enter = (key: number) => {
    index.set(key, index.size);
    low.set(key, index.size - 1);
    open.add(key);
    component.push(key);
    return { key, next: precedents(key), i: 0 };
  };

  for (const root of keys) {
    if (index.has(root)) continue;
    const stack = [enter(root)];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const { key } = frame;
      if (frame.i < frame.next.length) {
        const dep = frame.next[frame.i++];
        if (dep === key) cyclic.add(key);
        else if (!index.has(dep)) stack.push(enter(dep));
        else if (open.has(dep)) low.set(key, Math.min(low.get(key)!, index.get(dep)!));
        continue;
      }
      stack.pop();
      const parent = stack[stack.length - 1];
      if (parent) low.set(parent.key, Math.min(low.get(parent.key)!, low.get(key)!));
      if (low.get(key) !== index.get(key)) continue;
      const members = component.splice(component.lastIndexOf(key));
      for (const m of members) {
        open.delete(m);
        order.push(m);
        if (members.length > 1) cyclic.add(m);
      }
    }
  }
  return { order, cyclic };
}
