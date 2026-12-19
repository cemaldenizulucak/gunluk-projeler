import { Injectable, OnDestroy } from '@angular/core';
import { analyze, type Analysis, type AnalyzeRequest } from './lib/engine';

export type RunOutcome = { kind: 'done'; analysis: Analysis } | { kind: 'timeout'; ms: number };

/** How long a single run may take before the worker is killed. */
export const TIMEOUT_MS = 1500;

/**
 * Runs regexes in a Web Worker with a time limit. If the browser has no Worker
 * (tests, very old browsers) it falls back to running on the main thread.
 */
@Injectable({ providedIn: 'root' })
export class RegexRunner implements OnDestroy {
  private worker: Worker | null = null;
  private nextId = 0;
  private pending: { id: number; resolve: (o: RunOutcome) => void; timer: ReturnType<typeof setTimeout> } | null =
    null;

  run(req: AnalyzeRequest, abort?: AbortSignal): Promise<RunOutcome> {
    if (typeof Worker === 'undefined') return Promise.resolve({ kind: 'done', analysis: analyze(req) });

    // A newer request replaces an unfinished one. If the old one is still
    // busy (maybe stuck in backtracking), throw that worker away.
    if (this.pending) this.kill();

    const worker = this.ensureWorker();
    const id = ++this.nextId;
    return new Promise<RunOutcome>((resolve) => {
      const timer = setTimeout(() => {
        this.kill();
        resolve({ kind: 'timeout', ms: TIMEOUT_MS });
      }, TIMEOUT_MS);
      this.pending = { id, resolve, timer };
      abort?.addEventListener('abort', () => {
        if (this.pending?.id === id) this.kill();
      });
      worker.postMessage({ id, req });
    });
  }

  ngOnDestroy(): void {
    this.kill();
  }

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./regex.worker', import.meta.url), { type: 'module' });
      this.worker.addEventListener('message', ({ data }: MessageEvent<{ id: number; analysis: Analysis }>) => {
        const p = this.pending;
        if (!p || p.id !== data.id) return;
        clearTimeout(p.timer);
        this.pending = null;
        p.resolve({ kind: 'done', analysis: data.analysis });
      });
    }
    return this.worker;
  }

  private kill(): void {
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending = null;
    this.worker?.terminate();
    this.worker = null;
  }
}
