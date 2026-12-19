/// <reference lib="webworker" />
import { analyze, type AnalyzeRequest } from './lib/engine';

// Runs the user's regex off the main thread, so a catastrophic pattern
// like (a+)+$ can be stopped (worker.terminate()) instead of freezing the tab.
addEventListener('message', ({ data }: MessageEvent<{ id: number; req: AnalyzeRequest }>) => {
  postMessage({ id: data.id, analysis: analyze(data.req) });
});
