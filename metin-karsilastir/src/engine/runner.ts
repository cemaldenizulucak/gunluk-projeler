import { diffLines, type Diff } from './diff';
import type { Request } from './diff.worker';
import { splitLines } from './text';

/**
 * Runs comparisons in a worker so typing and scrolling stay smooth. A worker
 * can't be interrupted, so an outdated comparison is ended with its worker.
 */
export class DiffRunner {
  private worker: Worker | null = null;
  private busy = false;

  run(request: Request, done: (diff: Diff) => void, failed: () => void) {
    if (typeof Worker === 'undefined') {
      done(diffLines(splitLines(request.a), splitLines(request.b), request.options));
      return;
    }
    if (this.busy) this.stop();
    this.worker ??= new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' });
    this.busy = true;
    this.worker.onmessage = ({ data }: MessageEvent<Diff>) => {
      this.busy = false;
      done(data);
    };
    this.worker.onerror = () => {
      this.stop();
      failed();
    };
    this.worker.postMessage(request);
  }

  stop() {
    this.worker?.terminate();
    this.worker = null;
    this.busy = false;
  }
}
