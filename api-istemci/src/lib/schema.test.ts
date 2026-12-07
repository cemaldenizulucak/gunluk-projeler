import { describe, expect, it } from 'vitest';
import { requestSchema } from './schema';
import type { RequestDraft } from './types';

const base: RequestDraft = { method: 'GET', url: 'https://a.test', params: [], headers: [], bodyType: 'none', body: '' };
const vars = [{ key: 'host', value: 'https://a.test' }];
const messages = (d: Partial<RequestDraft>) => {
  const r = requestSchema(vars).safeParse({ ...base, ...d });
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('requestSchema', () => {
  it('accepts a simple request', () => {
    expect(messages({})).toEqual([]);
    expect(messages({ url: '{{host}}/users' })).toEqual([]);
  });

  it('requires an http(s) URL', () => {
    expect(messages({ url: '  ' })).toEqual(['url: Enter a URL']);
    expect(messages({ url: 'ftp://a.test' })[0]).toMatch(/http:\/\/ or https:\/\//);
    expect(messages({ url: 'not a url' })[0]).toMatch(/http:\/\//);
  });

  it('names unknown variables', () => {
    expect(messages({ url: '{{api}}/x' })).toEqual(['url: Unknown variable {{api}}. Add it in the Variables tab.']);
  });

  it('checks header names and ignores empty or disabled rows', () => {
    expect(
      messages({
        headers: [
          { key: '', value: '', enabled: true },
          { key: 'Bad Name', value: 'x', enabled: false },
          { key: 'Bad Name', value: 'x', enabled: true },
          { key: '', value: 'orphan', enabled: true },
        ],
      }),
    ).toEqual(['headers.2.key: Letters, digits and - only', 'headers.3.key: Name is required']);
  });

  it('validates JSON bodies only when the method sends a body', () => {
    expect(messages({ method: 'POST', bodyType: 'json', body: '{"a":}' })[0]).toMatch(/^body: Invalid JSON/);
    expect(messages({ method: 'GET', bodyType: 'json', body: '{"a":}' })).toEqual([]);
    expect(messages({ method: 'POST', bodyType: 'text', body: '{"a":}' })).toEqual([]);
  });

  it('requires a name for a param that has a value', () => {
    expect(messages({ params: [{ key: '', value: '1', enabled: true }] })).toEqual(['params.0.key: Name is required']);
  });
});
