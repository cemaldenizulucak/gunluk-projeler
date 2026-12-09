import { runTask, type Request, type Response } from './tasks';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result);
        else p.reject(new Error(e.data.error ?? 'Worker failed'));
      };
      worker.onerror = () => {
        for (const p of pending.values()) p.reject(new Error('Worker crashed'));
        pending.clear();
        worker = null;
      };
    } catch {
      return null;
    }
  }
  return worker;
}

/** Runs a heavy task in the Web Worker; falls back to the main thread where workers are unavailable (tests, old browsers). */
export function run<R extends Request>(req: R): Promise<Response<R>> {
  const w = getWorker();
  if (!w) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(runTask(req) as Response<R>);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }, 0);
    });
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, req });
  });
}
