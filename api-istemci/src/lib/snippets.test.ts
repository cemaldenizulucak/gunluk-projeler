import { describe, expect, it } from 'vitest';
import { shellQuote, toCurl, toFetch } from './snippets';

describe('snippets', () => {
  it('quotes only when needed and escapes single quotes', () => {
    expect(shellQuote('https://a.test/x')).toBe('https://a.test/x');
    expect(shellQuote("it's here")).toBe(`'it'\\''s here'`);
  });

  it('builds a cURL command', () => {
    expect(
      toCurl({ method: 'POST', url: 'https://a.test/x?a=1&b=2', headers: [['Content-Type', 'application/json']], body: '{"a":1}' }),
    ).toBe(`curl -X POST 'https://a.test/x?a=1&b=2' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{"a":1}'`);
    expect(toCurl({ method: 'GET', url: 'https://a.test', headers: [] })).toBe('curl https://a.test');
  });

  it('builds a fetch call that stringifies JSON bodies', () => {
    const code = toFetch({ method: 'POST', url: 'https://a.test', headers: [['Content-Type', 'application/json']], body: '{"a":1}' });
    expect(code).toContain('method: "POST"');
    expect(code).toContain('"Content-Type": "application/json"');
    expect(code).toContain('body: JSON.stringify({\n    "a": 1\n  })');
  });
});
