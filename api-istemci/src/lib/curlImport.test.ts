import { describe, expect, it } from 'vitest';
import { CurlParseError, parseCurl, tokenize } from './curlImport';

describe('tokenize', () => {
  it('handles quotes, escapes and line continuations', () => {
    expect(tokenize(`curl 'a b' "c \\"d\\"" e\\ f \\\n -s`)).toEqual(['curl', 'a b', 'c "d"', 'e f', '-s']);
  });

  it('rejects an unclosed quote', () => {
    expect(() => tokenize(`curl 'oops`)).toThrow(CurlParseError);
  });
});

describe('parseCurl', () => {
  it('reads a "Copy as cURL" command from dev tools', () => {
    const d = parseCurl(`curl 'https://api.test/items?page=2' \\
  -H 'accept: application/json' \\
  -H 'content-type: application/json' \\
  --data-raw '{"name":"pen","qty":3}' \\
  --compressed`);
    expect(d.method).toBe('POST');
    expect(d.url).toBe('https://api.test/items?page=2');
    expect(d.params).toEqual([{ key: 'page', value: '2', enabled: true }]);
    expect(d.headers.map((h) => `${h.key}=${h.value}`)).toEqual(['accept=application/json', 'content-type=application/json']);
    expect(d.bodyType).toBe('json');
    expect(d.body).toBe('{\n  "name": "pen",\n  "qty": 3\n}');
  });

  it('supports -X, --json, -u and --flag=value', () => {
    const d = parseCurl(`curl -X PATCH --url=https://api.test/1 --json '{"a":1}' -u user:pass`);
    expect(d.method).toBe('PATCH');
    expect(d.url).toBe('https://api.test/1');
    expect(d.headers.map((h) => h.key)).toEqual(['Authorization', 'Content-Type', 'Accept']);
    expect(d.headers[0]!.value).toBe(`Basic ${btoa('user:pass')}`);
  });

  it('adds https:// to bare hosts and defaults to GET', () => {
    const d = parseCurl('$ curl -sL example.com/x');
    expect(d).toMatchObject({ method: 'GET', url: 'https://example.com/x', bodyType: 'none' });
  });

  it('explains what is wrong', () => {
    expect(() => parseCurl('wget https://a.test')).toThrow('must start with curl');
    expect(() => parseCurl('curl -H "A: b"')).toThrow('No URL');
    expect(() => parseCurl('curl -X FETCH https://a.test')).toThrow('Unsupported method FETCH');
  });
});
