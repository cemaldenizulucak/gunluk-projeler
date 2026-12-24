/// <reference lib="webworker" />
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { SqlEngine } from './engine';
import type { Reply, Request } from './client';

declare const self: DedicatedWorkerGlobalScope;

const engine = initSqlJs({ locateFile: () => wasmUrl, useOldExtensionFunctions: false }).then((sql) => new SqlEngine(sql));

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Reply;
  const transfer: Transferable[] = [];
  try {
    const target = (await engine) as unknown as Record<string, (...args: unknown[]) => unknown>;
    const value = target[data.method]!(...data.args);
    // Database copies can be megabytes: hand the memory over instead of copying it.
    const bytes = value instanceof Uint8Array ? value : (value as { snapshot?: Uint8Array | null } | null)?.snapshot;
    if (bytes) transfer.push(bytes.buffer as ArrayBuffer);
    reply = { id: data.id, ok: true, value };
  } catch (error) {
    reply = { id: data.id, ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply, transfer);
};
