import { sameId, type Id, type Op, type Side } from './doc';

/**
 * Typing produces one operation per character. For storage and sending, neighbours that follow
 * each other are packed: a typed sentence becomes one entry.
 */
export type Packed =
  | ['i', site: string, n: number, parent: [string, number] | null, side: Side, text: string]
  | ['d', site: string, n: number, targetSite: string, targetN: number, count: number, step: 1 | -1];

export function pack(ops: readonly Op[]): Packed[] {
  const out: Packed[] = [];
  let run: Packed | null = null;
  let last: Op | null = null;
  for (const op of ops) {
    const follows = last && op.id.site === last.id.site && op.id.n === last.id.n + 1;
    if (op.k === 'i') {
      if (follows && run?.[0] === 'i' && op.side === 'r' && op.parent && sameId(op.parent, last!.id)) run[5] += op.ch;
      else out.push((run = ['i', op.id.site, op.id.n, op.parent && [op.parent.site, op.parent.n], op.side, op.ch]));
    } else {
      const step = last?.k === 'd' && last.target.site === op.target.site ? op.target.n - last.target.n : 0;
      if (follows && run?.[0] === 'd' && (step === 1 || step === -1) && (run[5] === 1 || run[6] === step)) {
        run[5]++;
        run[6] = step;
      } else out.push((run = ['d', op.id.site, op.id.n, op.target.site, op.target.n, 1, 1]));
    }
    last = op;
  }
  return out;
}

export function unpack(packed: readonly Packed[]): Op[] {
  const ops: Op[] = [];
  for (const entry of packed) {
    if (entry[0] === 'i') {
      const [, site, start, parent, side, text] = entry;
      let n = start;
      let hangsOn: Id | null = parent && { site: parent[0], n: parent[1] };
      for (const ch of text) {
        const id = { site, n };
        ops.push({ k: 'i', id, parent: hangsOn, side: n === start ? side : 'r', ch });
        hangsOn = id;
        n++;
      }
    } else {
      const [, site, n, targetSite, targetN, count, step] = entry;
      for (let i = 0; i < count; i++) {
        ops.push({ k: 'd', id: { site, n: n + i }, target: { site: targetSite, n: targetN + i * step } });
      }
    }
  }
  return ops;
}
