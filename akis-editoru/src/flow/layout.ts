import { topologicalOrder, type Flow } from '../engine/graph';
import { nodeSize, snap, type Point } from './geometry';

const COLUMN_GAP = 56;
const ROW_GAP = 32;
const WIRE_LANE = 24;
const SWEEPS = 12;

/** A real node, or a placeholder where a long wire passes through a column. */
interface Item {
  id: string;
  height: number;
  width: number;
  before: string[];
  after: string[];
}

/**
 * Layered layout in the style of Sugiyama:
 * 1. give every node a column, so that wires only run to the right
 * 2. add placeholders where a wire crosses a column, so it gets a lane of its own
 * 3. sort each column by the average place of its neighbours, and keep the order with the fewest crossings
 * 4. move items towards their neighbours without letting them overlap
 * Parts that are not connected are placed below each other.
 */
export function arrange(flow: Flow): Map<string, Point> {
  const positions = new Map<string, Point>();
  let top = 0;
  for (const part of connectedParts(flow)) {
    const placed = arrangePart(part);
    let bottom = top;
    const highest = Math.min(...[...placed.values()].map((point) => point.y));
    for (const node of part.nodes) {
      const point = placed.get(node.id)!;
      const y = snap(point.y - highest + top);
      positions.set(node.id, { x: snap(point.x), y });
      bottom = Math.max(bottom, y + nodeSize(node).height);
    }
    top = bottom + ROW_GAP * 2;
  }
  return positions;
}

function connectedParts(flow: Flow): Flow[] {
  const parent = new Map(flow.nodes.map((node) => [node.id, node.id]));
  const root = (id: string): string => {
    const up = parent.get(id)!;
    return up === id ? id : root(up);
  };
  for (const edge of flow.edges) parent.set(root(edge.source), root(edge.target));
  const parts = new Map<string, Flow>();
  for (const node of flow.nodes) {
    const key = root(node.id);
    if (!parts.has(key)) parts.set(key, { nodes: [], edges: [] });
    parts.get(key)!.nodes.push(node);
  }
  for (const edge of flow.edges) parts.get(root(edge.source))!.edges.push(edge);
  return [...parts.values()];
}

function assignColumns(flow: Flow): Map<string, number> {
  const order = topologicalOrder(flow);
  const sourcesOf = (id: string) => flow.edges.filter((edge) => edge.target === id).map((edge) => edge.source);
  const rank = (starts: ReadonlyMap<string, number>) => {
    const column = new Map<string, number>();
    for (const node of order) {
      const sources = sourcesOf(node.id).map((id) => column.get(id) ?? 0);
      column.set(node.id, sources.length === 0 ? (starts.get(node.id) ?? 0) : Math.max(...sources) + 1);
    }
    return column;
  };
  const first = rank(new Map());
  // Starting nodes move right, next to the first node that has to be where it is because of its other inputs.
  // This keeps wires short. Nodes that only depend on a moved one follow in the second pass.
  const starts = new Map<string, number>();
  for (const node of order) {
    if (sourcesOf(node.id).length > 0) continue;
    const targets = flow.edges.filter((edge) => edge.source === node.id).map((edge) => edge.target);
    const fixed = targets.filter((target) => sourcesOf(target).some((id) => id !== node.id && first.get(id) === first.get(target)! - 1));
    if (fixed.length > 0) starts.set(node.id, Math.min(...fixed.map((target) => first.get(target)!)) - 1);
  }
  const column = rank(starts);
  const leftmost = Math.min(...column.values());
  return new Map([...column].map(([id, at]) => [id, at - leftmost]));
}

function arrangePart(flow: Flow): Map<string, Point> {
  const column = assignColumns(flow);
  const items = new Map<string, Item>();
  const columns: string[][] = Array.from({ length: Math.max(...column.values()) + 1 }, () => []);
  const add = (id: string, at: number, width: number, height: number) => {
    items.set(id, { id, width, height, before: [], after: [] });
    columns[at]!.push(id);
  };
  const link = (from: string, to: string) => {
    items.get(from)!.after.push(to);
    items.get(to)!.before.push(from);
  };
  for (const node of flow.nodes) {
    const size = nodeSize(node);
    add(node.id, column.get(node.id)!, size.width, size.height);
  }
  for (const edge of flow.edges) {
    let previous = edge.source;
    for (let at = column.get(edge.source)! + 1; at < column.get(edge.target)!; at++) {
      const id = `${edge.id}@${at}`;
      add(id, at, 0, WIRE_LANE);
      link(previous, id);
      previous = id;
    }
    link(previous, edge.target);
  }

  const ordered = reduceCrossings(columns, items);
  const middle = placeRows(ordered, items);

  const result = new Map<string, Point>();
  let x = 0;
  for (const ids of ordered) {
    const width = Math.max(...ids.map((id) => items.get(id)!.width));
    for (const id of ids) result.set(id, { x, y: middle.get(id)! - items.get(id)!.height / 2 });
    x += width + COLUMN_GAP;
  }
  return result;
}

export function countCrossings(columns: readonly string[][], items: ReadonlyMap<string, Pick<Item, 'after'>>): number {
  let crossings = 0;
  for (let at = 0; at + 1 < columns.length; at++) {
    const place = new Map(columns[at + 1]!.map((id, index) => [id, index]));
    const wires = columns[at]!.flatMap((id, from) => items.get(id)!.after.map((target) => ({ from, to: place.get(target)! })));
    for (let i = 0; i < wires.length; i++) {
      for (let j = i + 1; j < wires.length; j++) {
        if ((wires[i]!.from - wires[j]!.from) * (wires[i]!.to - wires[j]!.to) < 0) crossings++;
      }
    }
  }
  return crossings;
}

function reduceCrossings(start: string[][], items: ReadonlyMap<string, Item>): string[][] {
  let best = start;
  let bestCount = countCrossings(start, items);
  let current = start;
  for (let sweep = 0; sweep < SWEEPS && bestCount > 0; sweep++) {
    const forward = sweep % 2 === 0;
    current = current.map((ids) => [...ids]);
    for (let step = 1; step < current.length; step++) {
      const at = forward ? step : current.length - 1 - step;
      const fixed = new Map(current[forward ? at - 1 : at + 1]!.map((id, index) => [id, index]));
      const weight = new Map(
        current[at]!.map((id, index) => {
          const item = items.get(id)!;
          const neighbours = (forward ? item.before : item.after).map((other) => fixed.get(other)!);
          return [id, neighbours.length === 0 ? index : neighbours.reduce((sum, value) => sum + value, 0) / neighbours.length];
        }),
      );
      current[at]!.sort((a, b) => weight.get(a)! - weight.get(b)!);
    }
    const count = countCrossings(current, items);
    if (count < bestCount) [best, bestCount] = [current, count];
  }
  return best;
}

/** Returns the vertical middle of every item. The order inside a column never changes here. */
function placeRows(columns: readonly string[][], items: ReadonlyMap<string, Item>): Map<string, number> {
  const middle = new Map<string, number>();
  for (const ids of columns) {
    const total = ids.reduce((sum, id) => sum + items.get(id)!.height + ROW_GAP, -ROW_GAP);
    let y = -total / 2;
    for (const id of ids) {
      const { height } = items.get(id)!;
      middle.set(id, y + height / 2);
      y += height + ROW_GAP;
    }
  }
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const forward = sweep % 2 === 0;
    for (const ids of forward ? columns : [...columns].reverse()) {
      const wish = ids.map((id) => {
        const item = items.get(id)!;
        const near = forward ? item.before : item.after;
        const neighbours = near.length > 0 ? near : forward ? item.after : item.before;
        return neighbours.length === 0 ? middle.get(id)! : neighbours.reduce((sum, other) => sum + middle.get(other)!, 0) / neighbours.length;
      });
      const half = ids.map((id) => items.get(id)!.height / 2);
      separate(wish, half).forEach((value, index) => middle.set(ids[index]!, value));
    }
  }
  return middle;
}

/**
 * Finds places close to the wished ones, with a gap between neighbours. Items that would touch form a block,
 * and the block sits at the average of what its members want (pool adjacent violators).
 */
export function separate(wish: readonly number[], half: readonly number[], gap = ROW_GAP): number[] {
  const offsets: number[] = [];
  half.forEach((value, index) => offsets.push(index === 0 ? 0 : offsets[index - 1]! + half[index - 1]! + gap + value));
  const blocks: { sum: number; count: number }[] = [];
  wish.forEach((value, index) => {
    let block = { sum: value - offsets[index]!, count: 1 };
    for (let last = blocks.at(-1); last && last.sum / last.count > block.sum / block.count; last = blocks.at(-1)) {
      blocks.pop();
      block = { sum: last.sum + block.sum, count: last.count + block.count };
    }
    blocks.push(block);
  });
  return blocks.flatMap((block) => Array<number>(block.count).fill(block.sum / block.count)).map((base, index) => base + offsets[index]!);
}
