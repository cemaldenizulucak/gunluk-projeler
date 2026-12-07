import { methodHasBody, type ErrorKind, type RequestDraft, type ResolvedRequest, type ResponseResult, type Variable } from './types';
import { interpolate } from './variables';

/** Fills in variables and turns the form into exactly what `fetch` receives. */
export function resolveRequest(d: RequestDraft, vars: Variable[]): ResolvedRequest {
  const fill = (t: string) => interpolate(t, vars).result;
  const headers: [string, string][] = d.headers.filter((h) => h.enabled && h.key.trim()).map((h) => [fill(h.key.trim()), fill(h.value)]);

  let body: string | undefined;
  if (methodHasBody(d.method) && d.bodyType !== 'none' && d.body !== '') {
    body = fill(d.body);
    const hasType = headers.some(([k]) => k.toLowerCase() === 'content-type');
    if (!hasType) headers.push(['Content-Type', d.bodyType === 'json' ? 'application/json' : 'text/plain;charset=UTF-8']);
  }
  return { method: d.method, url: fill(d.url.trim()), headers, ...(body !== undefined ? { body } : {}) };
}

export class RequestError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

export interface SendOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export const DEFAULT_TIMEOUT_MS = 30_000;

/** Sends the request and measures it. Throws `RequestError` for network errors, timeouts and cancels. */
export async function sendRequest(req: ResolvedRequest, opts: SendOptions = {}): Promise<ResponseResult> {
  const { signal, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch, now = () => performance.now() } = opts;
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const start = now();
  try {
    const res = await fetchImpl(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body,
      signal: controller.signal,
    });
    const body = req.method === 'HEAD' ? '' : await res.text();
    const timeMs = now() - start;
    const headers = [...res.headers.entries()].sort(([a], [b]) => a.localeCompare(b));
    const length = Number(res.headers.get('content-length'));
    return {
      status: res.status,
      statusText: res.statusText,
      ok: res.ok,
      timeMs,
      sizeBytes: body ? new TextEncoder().encode(body).length : Number.isFinite(length) ? length : 0,
      headers,
      body,
      contentType: res.headers.get('content-type') ?? '',
    };
  } catch (e) {
    if (timedOut) throw new RequestError('timeout', `No response after ${Math.round(timeoutMs / 1000)} seconds.`);
    if (signal?.aborted) throw new RequestError('aborted', 'Request cancelled.');
    const message = e instanceof Error ? e.message : String(e);
    throw new RequestError('network', message);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
