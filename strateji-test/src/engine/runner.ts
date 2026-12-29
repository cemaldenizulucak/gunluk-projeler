import type { Cell, SweepJob } from './sweep';
import type { SweepMessage } from './sweep.worker';

/** Runs a sweep away from the page. The returned function ends it. */
export function runSweep(job: SweepJob, onCells: (cells: Cell[], done: boolean) => void, onError: () => void) {
  const worker = new Worker(new URL('./sweep.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<SweepMessage>) => {
    onCells(data.cells, data.done);
    if (data.done) worker.terminate();
  };
  worker.onerror = () => {
    worker.terminate();
    onError();
  };
  worker.postMessage(job);
  return () => worker.terminate();
}
