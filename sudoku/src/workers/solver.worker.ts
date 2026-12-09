import { runTask, type Request } from '../lib/tasks';

// Minimal typing for the worker scope (the app's tsconfig uses the DOM lib, not "webworker").
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<{ id: number; req: Request }>) => void) | null;
  postMessage: (message: unknown) => void;
};

// Generating hard puzzles and running the backtracking solver can take a moment;
// doing it here keeps the board, timer and buttons responsive on the main thread.
scope.onmessage = (e) => {
  const { id, req } = e.data;
  try {
    scope.postMessage({ id, ok: true, result: runTask(req) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
