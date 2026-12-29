import { sweep, type Cell, type SweepJob } from './sweep';

export type SweepMessage = { done: false; cells: Cell[] } | { done: true; cells: Cell[] };

self.onmessage = ({ data }: MessageEvent<SweepJob>) => {
  let cells: Cell[] = [];
  let sent = performance.now();
  for (const cell of sweep(data)) {
    cells.push(cell);
    if (performance.now() - sent > 80) {
      self.postMessage({ done: false, cells } satisfies SweepMessage);
      cells = [];
      sent = performance.now();
    }
  }
  self.postMessage({ done: true, cells } satisfies SweepMessage);
};
