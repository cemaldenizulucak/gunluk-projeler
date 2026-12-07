import { describe, expect, it } from 'vitest';
import { formatBytes, formatDuration, prettyBody, statusTone, tokenizeJson } from './format';

describe('format', () => {
  it('formats sizes and durations', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
    expect(formatDuration(123.4)).toBe('123 ms');
    expect(formatDuration(1520)).toBe('1.52 s');
  });

  it('maps status codes to tones', () => {
    expect([101, 204, 304, 404, 503].map(statusTone)).toEqual(['info', 'success', 'redirect', 'client', 'server']);
  });

  it('pretty-prints JSON and leaves other text alone', () => {
    expect(prettyBody('{"a":[1,2]}', 'application/json')).toEqual({ text: '{\n  "a": [\n    1,\n    2\n  ]\n}', isJson: true });
    expect(prettyBody('{broken', 'application/json')).toEqual({ text: '{broken', isJson: false });
    expect(prettyBody('<h1>hi</h1>', 'text/html')).toEqual({ text: '<h1>hi</h1>', isJson: false });
  });

  it('tokenizes JSON and keeps every character', () => {
    const text = '{\n  "id": 7,\n  "name": "a \\"b\\"",\n  "ok": true,\n  "x": null\n}';
    const tokens = tokenizeJson(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.filter((t) => t.type === 'key').map((t) => t.text)).toEqual(['"id"', '"name"', '"ok"', '"x"']);
    expect(tokens.find((t) => t.type === 'string')?.text).toBe('"a \\"b\\""');
    expect(tokens.filter((t) => t.type === 'number' || t.type === 'boolean' || t.type === 'null').map((t) => t.text)).toEqual([
      '7',
      'true',
      'null',
    ]);
  });
});
