export interface Span {
  id: string;
  from: number;
  to: number;
}
export interface Slot {
  col: number;
  cols: number;
  /** Columns this block may fill to its right because nothing is there. */
  width: number;
}

/**
 * Side-by-side layout for one day. Blocks that touch in time, directly or through others, form a
 * group that shares the same number of columns. Each block takes the first free column, then grows
 * to the right until it meets another block.
 */
export function layoutDay(spans: Span[]): Map<string, Slot> {
  const result = new Map<string, Slot>();
  const sorted = [...spans].sort(
    (a, b) => a.from - b.from || b.to - a.to || (a.id < b.id ? -1 : 1),
  );
  let group: Span[][] = [];
  let groupEnd = -Infinity;

  const close = () => {
    group.forEach((column, col) => {
      for (const s of column) {
        let width = 1;
        while (
          col + width < group.length &&
          !group[col + width].some((o) => o.from < s.to && o.to > s.from)
        )
          width++;
        result.set(s.id, { col, cols: group.length, width });
      }
    });
    group = [];
  };

  for (const s of sorted) {
    if (s.from >= groupEnd) close();
    groupEnd = Math.max(group.length ? groupEnd : -Infinity, s.to);
    const free = group.find((column) => column[column.length - 1].to <= s.from);
    if (free) free.push(s);
    else group.push([s]);
  }
  close();
  return result;
}

/** Rows for bars that cover whole days (both ends included): each takes the first row that is free. */
export function layoutLanes(spans: Span[]): Map<string, number> {
  const ends: number[] = [];
  const result = new Map<string, number>();
  const sorted = [...spans].sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from));
  for (const s of sorted) {
    let lane = ends.findIndex((end) => end < s.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = s.to;
    result.set(s.id, lane);
  }
  return result;
}
