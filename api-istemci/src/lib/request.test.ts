import { describe, expect, it, vi } from 'vitest';
import { RequestError, resolveRequest, sendRequest } from './request';
import type { RequestDraft } from './types';

const draft: RequestDraft = {
  method: 'POST',
  url: ' {{base}}/items ',
  params: [],
  headers: [
    { key: 'Authorization', value: 'Bearer {{token}}', enabled: true },
    { key: 'X-Off', value: '1', enabled: false },
    { key: '', value: '', enabled: true },
  ],
  bodyType: 'json',
  body: '{"name":"{{name}}"}',
};
const vars = [
  { key: 'base', value: 'https://api.test' },
  { key: 'token', value: 't0k' },
  { key: 'name', value: 'pen' },
];

describe('resolveRequest', () => {
  it('fills in variables, skips disabled headers and adds a JSON content type', () => {
    expect(resolveRequest(draft, vars)).toEqual({
      method: 'POST',
      url: 'https://api.test/items',
      headers: [
        ['Authorization', 'Bearer t0k'],
        ['Content-Type', 'application/json'],
      ],
      body: '{"name":"pen"}',
    });
  });

  it('keeps a content type the user set and drops the body for GET', () => {
    const r = resolveRequest({ ...draft, headers: [{ key: 'content-type', value: 'application/vnd+json', enabled: true }] }, vars);
    expect(r.headers).toEqual([['content-type', 'application/vnd+json']]);
    expect(resolveRequest({ ...draft, method: 'GET' }, vars).body).toBeUndefined();
  });
});

describe('sendRequest', () => {
  const req = { method: 'GET' as const, url: 'https://api.test/x', headers: [] };

  it('returns status, sorted headers, body, size and time', async () => {
    let t = 100;
    const fetchImpl = vi.fn(
      async () => new Response('{"ok":true}', { status: 201, headers: { 'Content-Type': 'application/json', 'X-B': '2' } }),
    );
    const res = await sendRequest(req, { fetchImpl, now: () => (t += 50) });
    expect(res).toMatchObject({ status: 201, ok: true, body: '{"ok":true}', sizeBytes: 11, timeMs: 50, contentType: 'application/json' });
    expect(res.headers.map(([k]) => k)).toEqual(['content-type', 'x-b']);
    expect(fetchImpl).toHaveBeenCalledWith('https://api.test/x', expect.objectContaining({ method: 'GET' }));
  });

  it('counts UTF-8 bytes, not characters', async () => {
    const res = await sendRequest(req, { fetchImpl: async () => new Response('çğ') });
    expect(res.sizeBytes).toBe(4);
  });

  it('reports network failures', async () => {
    const fetchImpl = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(sendRequest(req, { fetchImpl })).rejects.toMatchObject({ kind: 'network', message: 'Failed to fetch' });
  });

  const hanging: typeof fetch = (_url, init) =>
    new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));

  it('times out', async () => {
    await expect(sendRequest(req, { fetchImpl: hanging, timeoutMs: 10 })).rejects.toMatchObject({ kind: 'timeout' });
  });

  it('can be cancelled', async () => {
    const c = new AbortController();
    const p = sendRequest(req, { fetchImpl: hanging, signal: c.signal });
    c.abort();
    const err = await p.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RequestError);
    expect(err).toMatchObject({ kind: 'aborted' });
  });
});
