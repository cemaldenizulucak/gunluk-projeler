import { keyOf, type CharNode, type Id, type Op, type TextDoc } from './doc';

export interface Piece {
  who: string;
  ids: Id[];
}
/**
 * A place a person should look at.
 * both: two people wrote at the same spot. cut: one wrote inside text that the other deleted.
 */
export interface Spot {
  kind: 'both' | 'cut';
  pieces: Piece[];
  /** cut: who deleted the text around it. */
  by?: string;
  settled?: boolean;
}
export interface Share {
  who: string;
  added: number;
  removed: number;
}
export interface MergeReport {
  key: string;
  time: number;
  shares: Share[];
  spots: Spot[];
}

/** "Ada-k3x9" → "Ada". A person gets a new site for every visit, so ids are never used twice. */
export const nameOf = (site: string) => site.split('-')[0]!;

/** Merging letters always works. Merging meaning does not, so this finds the places to check. */
export function reportMerge(doc: TextDoc, mine: readonly Op[], theirs: readonly Op[], time: number): MergeReport {
  const side = new Map<string, 0 | 1>();
  for (const op of mine) side.set(keyOf(op.id), 0);
  for (const op of theirs) side.set(keyOf(op.id), 1);
  const sideOf = (id: Id) => side.get(keyOf(id));

  const spots: Spot[] = [];
  let cluster: CharNode[] = [];
  const close = () => {
    const spot = cluster.length ? inspect(cluster, sideOf) : null;
    if (spot) spots.push(spot);
    cluster = [];
  };
  for (const node of doc.visible()) {
    if (sideOf(node.id) === undefined) close();
    else cluster.push(node);
  }
  close();

  return {
    // The same on both sides, whoever writes the report.
    key: [mine, theirs].map((ops) => `${keyOf(ops[0]!.id)}+${ops.length}`).sort().join(' '),
    time,
    shares: countShares([...mine, ...theirs]),
    spots,
  };
}

function inspect(cluster: CharNode[], sideOf: (id: Id) => 0 | 1 | undefined): Spot | null {
  const written = [0, 1].map((side) => cluster.some((node) => sideOf(node.id) === side && node.ch.trim()));
  if (written[0] && written[1]) return { kind: 'both', pieces: toPieces(cluster) };
  if (!written[0] && !written[1]) return null;

  const other = written[0] ? 1 : 0;
  const cutAt = (start: CharNode | null, way: 'prev' | 'next') => {
    for (let node = start; node?.deletedBy.length; node = node[way]) {
      const by = node.deletedBy.find((id) => sideOf(id) === other);
      if (by) return by;
    }
    return null;
  };
  const by = cutAt(cluster[0]!.prev, 'prev');
  return by && cutAt(cluster.at(-1)!.next, 'next')
    ? { kind: 'cut', pieces: toPieces(cluster), by: nameOf(by.site) }
    : null;
}

function toPieces(nodes: CharNode[]): Piece[] {
  const pieces: Piece[] = [];
  for (const node of nodes) {
    const who = nameOf(node.id.site);
    const last = pieces.at(-1);
    if (last?.who === who) last.ids.push(node.id);
    else pieces.push({ who, ids: [node.id] });
  }
  return pieces;
}

function countShares(ops: readonly Op[]): Share[] {
  const shares = new Map<string, Share>();
  for (const op of ops) {
    const who = nameOf(op.id.site);
    const share = shares.get(who) ?? { who, added: 0, removed: 0 };
    if (op.k === 'i') share.added++;
    else share.removed++;
    shares.set(who, share);
  }
  return [...shares.values()].sort((a, b) => a.who.localeCompare(b.who));
}

export interface SpotView {
  open: boolean;
  before: string;
  after: string;
  pieces: { who: string; text: string }[];
  from: number;
  to: number;
}

/** The spot as it is now. It closes itself as soon as one of its pieces is gone. */
export function viewSpot(doc: TextDoc, spot: Spot): SpotView {
  const pieces = spot.pieces.map(({ who, ids }) => ({
    who,
    text: ids.map((id) => doc.find(id)).map((node) => (node && !node.deletedBy.length ? node.ch : '')).join(''),
  }));
  const first = doc.find(spot.pieces[0]!.ids[0]!);
  const last = doc.find(spot.pieces.at(-1)!.ids.at(-1)!);
  const open = !spot.settled && pieces.every((piece) => piece.text !== '');
  if (!open || !first || !last) return { open: false, before: '', after: '', pieces, from: 0, to: 0 };
  const from = doc.indexAfter(first.prev!);
  const to = doc.indexAfter(last);
  return {
    open,
    before: doc.text.slice(0, from).split('\n').at(-1)!.slice(-28),
    after: doc.text.slice(to).split('\n')[0]!.slice(0, 28),
    pieces,
    from,
    to,
  };
}
