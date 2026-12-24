import { CancelledError, type DbClient } from './types';

type Method = Exclude<keyof DbClient, 'cancel'>;

export interface Request {
  id: number;
  method: Method;
  args: unknown[];
}

export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; message: string };

type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

/** Calls the engine in a worker. A running query cannot be interrupted, so cancel() ends the whole worker. */
export class WorkerClient implements DbClient {
  private readonly createWorker: () => WorkerLike;
  private worker: WorkerLike | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();

  constructor(createWorker: () => WorkerLike) {
    this.createWorker = createWorker;
  }

  open: DbClient['open'] = (source) => this.call('open', source);
  run: DbClient['run'] = (statements) => this.call('run', statements);
  explain: DbClient['explain'] = (statement) => this.call('explain', statement);
  check: DbClient['check'] = (statement, solution, ordered) => this.call('check', statement, solution, ordered);
  inspectCsv: DbClient['inspectCsv'] = (text, options) => this.call('inspectCsv', text, options);
  importCsv: DbClient['importCsv'] = (text, options) => this.call('importCsv', text, options);
  exportFile: DbClient['exportFile'] = () => this.call('exportFile');

  cancel(): void {
    this.stop(new CancelledError());
  }

  private stop(error: Error): void {
    this.worker?.terminate();
    this.worker = null;
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const { reject } of waiting) reject(error);
  }

  private start(): WorkerLike {
    const worker = this.createWorker();
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const call = this.pending.get(data.id);
      if (!call) return;
      this.pending.delete(data.id);
      if (data.ok) call.resolve(data.value as never);
      else call.reject(new Error(data.message));
    };
    worker.onerror = (event) => this.stop(new Error(event.message || 'The database engine could not be loaded.'));
    return worker;
  }

  private call<T>(method: Method, ...args: unknown[]): Promise<T> {
    this.worker ??= this.start();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ id, method, args } satisfies Request);
    });
  }
}
