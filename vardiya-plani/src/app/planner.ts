import { Injectable } from '@angular/core';
import { Job, plan, Progress, Result } from './engine/plan';
import type { Message } from './planner.worker';

/** Runs the planner in a worker. Starting a new job or calling `stop` ends the one before. */
@Injectable({ providedIn: 'root' })
export class Planner {
  private worker: Worker | null = null;
  private settle: ((r: Result | null) => void) | null = null;

  /** `null` when the job was stopped. */
  run(job: Job, tell: (p: Progress) => void): Promise<Result | null> {
    this.stop();
    if (typeof Worker === 'undefined') return Promise.resolve(plan(job, tell));
    const worker = new Worker(new URL('./planner.worker', import.meta.url), { type: 'module' });
    this.worker = worker;
    return new Promise((resolve, reject) => {
      this.settle = resolve;
      worker.onmessage = ({ data }: MessageEvent<Message>) => {
        if (!data.result) return tell(data);
        worker.terminate();
        this.worker = this.settle = null;
        resolve(data.result);
      };
      worker.onerror = (e) => {
        worker.terminate();
        this.worker = this.settle = null;
        reject(new Error(e.message));
      };
      worker.postMessage(job);
    });
  }

  stop() {
    this.worker?.terminate();
    this.worker = null;
    this.settle?.(null);
    this.settle = null;
  }
}
