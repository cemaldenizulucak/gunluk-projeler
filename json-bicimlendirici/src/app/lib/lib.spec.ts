import { beautify, byteSize, formatBytes, minify, sortKeysDeep, stats } from './format';
import { childPathOf, lineColumn, lineStart, parseJson } from './parse';
import { repairJson } from './repair';
import { BROKEN_SAMPLE, SAMPLE, largeSample } from './samples';
import { containerPaths, flatten, previewOf, search, toJsAccessor, valueAt } from './tree';

const err = (text: string) => {
  const r = parseJson(text);
  if (r.ok) throw new Error('expected an error');
  return r.error;
};

describe('parseJson', () => {
  it('parses the same values as JSON.parse', () => {
    const inputs = [
      SAMPLE,
      '0',
      '-0.5e+10',
      '"a\\"b\\\\c\\/\\n\\u00e7\\ud83d\\ude00"',
      '[]',
      '{}',
      ' [1, [2, [3, {"a": null}]], true, false] ',
      largeSample(50),
    ];
    for (const t of inputs) {
      const r = parseJson(t);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toEqual(JSON.parse(t));
    }
  });

  it('reports line and column of the problem', () => {
    const e = err('{\n  "a": 1,\n  "b" 2\n}');
    expect(e).toMatchObject({ line: 3, column: 7 });
    expect(e.message).toBe(`Expected ':' after property name "b"`);
  });

  it.each([
    ['{"a": 1,}', 'Trailing comma before }'],
    ['[1, 2, ]', 'Trailing comma before ]'],
    ["{'a': 1}", 'Property names must use double quotes, not single quotes'],
    ['{"a": \'x\'}', 'Strings must use double quotes, not single quotes'],
    ['{"a": 1 // note\n}', "Expected ',' or '}' after a property value, found '/' (comments are not allowed in JSON)"],
    ['// c\n{}', 'Comments are not allowed in JSON'],
    ['{"a": True}', "Unknown word 'True' (use true)"],
    ['{"a": None}', "Unknown word 'None' (use null)"],
    ['[undefined]', "Unknown word 'undefined' (not valid JSON, use null)"],
    ['[01]', 'Numbers cannot have leading zeros'],
    ['[1.]', 'Expected a digit after the decimal point'],
    ['[-]', 'Expected a digit after the minus sign'],
    ['"abc', 'Unterminated string'],
    ['"a\nb"', 'Line break inside a string (use \\n)'],
    ['"\\x"', "Invalid escape '\\x'"],
    ['"\\u12"', 'Invalid \\u escape, expected 4 hex digits'],
    ['{"a": 1} {"b": 2}', "Unexpected '{' after the end of the JSON value"],
    ['[1 2]', "Expected ',' or ']' after an array item, found '2'"],
    ['{"a": 1', "Expected ',' or '}' after a property value, found end of input"],
    ['   ', 'The input is empty'],
  ])('explains %j', (text, message) => {
    expect(err(text).message).toBe(message);
  });

  it('points at the start of the bad token', () => {
    expect(err('[1, tru]')).toMatchObject({ offset: 4, line: 1, column: 5 });
    expect(err('"abc')).toMatchObject({ offset: 0 });
  });

  it('lists duplicate keys by path and keeps the last value', () => {
    const r = parseJson('{"a": 1, "b": {"c": 1, "c": 2}, "a": 3}');
    expect(r.ok && r.duplicateKeys).toEqual(['$.b.c', '$.a']);
    expect(r.ok && r.value).toEqual({ a: 3, b: { c: 2 } });
  });

  it('keeps "__proto__" as an ordinary key', () => {
    const r = parseJson('{"__proto__": {"polluted": true}}');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.value as object)).toEqual(['__proto__']);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('survives extremely deep nesting', () => {
    const deep = '['.repeat(200_000) + ']'.repeat(200_000);
    const r = parseJson(deep);
    if (!r.ok) expect(r.error.message).toBe('The JSON is nested too deeply to display');
  });
});

describe('positions and paths', () => {
  it('converts offsets to line/column and back', () => {
    const t = 'ab\ncd\nef';
    expect(lineColumn(t, 0)).toEqual({ line: 1, column: 1 });
    expect(lineColumn(t, 4)).toEqual({ line: 2, column: 2 });
    expect(lineStart(t, 3)).toBe(6);
    expect(lineStart(t, 9)).toBe(t.length);
  });

  it('builds JSONPath for identifiers, odd keys and indexes', () => {
    expect(childPathOf('$', 'name')).toBe('$.name');
    expect(childPathOf('$', 'first name')).toBe('$["first name"]');
    expect(childPathOf('$', '1st')).toBe('$["1st"]');
    expect(childPathOf('$.a', 3)).toBe('$.a[3]');
    expect(toJsAccessor('$.menu[0]["vegan option"]')).toBe('data.menu[0]["vegan option"]');
  });

  it('reads values back from a path', () => {
    const r = parseJson(SAMPLE);
    if (!r.ok) throw new Error();
    expect(valueAt(r.value, '$')).toBe(r.value);
    expect(valueAt(r.value, '$.address.geo.lat')).toBe(38.4237);
    expect(valueAt(r.value, '$.menu[1]["vegan option"]')).toBe(true);
    expect(valueAt(r.value, '$.menu[9]')).toBeUndefined();
    expect(valueAt(r.value, '$.nope.deeper')).toBeUndefined();
  });
});

describe('format', () => {
  const v = { b: [1, { d: 1, c: 2 }], a: 'x' };

  it('beautifies with 2, 4 or tab indent', () => {
    expect(beautify(v, 2)).toBe(JSON.stringify(v, null, 2));
    expect(beautify(v, 4)).toContain('\n    "b"');
    expect(beautify(v, 'tab')).toContain('\n\t"b"');
  });

  it('minifies and optionally sorts keys deeply', () => {
    expect(minify(v)).toBe('{"b":[1,{"d":1,"c":2}],"a":"x"}');
    expect(minify(v, true)).toBe('{"a":"x","b":[1,{"c":2,"d":1}]}');
    expect(Object.keys(sortKeysDeep(v) as object)).toEqual(['a', 'b']);
  });

  it('counts nodes and depth', () => {
    expect(stats(v)).toEqual({ objects: 2, arrays: 1, keys: 4, strings: 1, numbers: 3, booleans: 0, nulls: 0, maxDepth: 3 });
    expect(stats(null).nulls).toBe(1);
  });

  it('measures UTF-8 bytes and formats sizes', () => {
    expect(byteSize('ç')).toBe(2);
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
  });
});

describe('repairJson', () => {
  it('turns the broken sample into valid JSON and lists the fixes', () => {
    const r = repairJson(BROKEN_SAMPLE);
    const parsed = parseJson(r.text);
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.value).toEqual({
      name: 'Daily projects',
      version: 2,
      features: ['tree view', 'virtual scroll', 'repair'],
      published: true,
    });
    expect(r.changes).toEqual(
      expect.arrayContaining([
        'Removed comments',
        'Quoted property names',
        'Converted single quotes to double quotes',
        'Removed trailing commas',
        'Replaced True with true',
      ]),
    );
  });

  it('handles quotes inside single-quoted strings and keeps strings untouched', () => {
    const r = repairJson(`{'say': 'he said "hi" and it\\'s // fine', "url": "http://x.y/*z*/"}`);
    expect(JSON.parse(r.text)).toEqual({ say: `he said "hi" and it's // fine`, url: 'http://x.y/*z*/' });
  });

  it('maps Python and JS literals, block comments and raw line breaks', () => {
    const r = repairJson('{a: None, /* c */ b: [NaN, undefined], c: "x\ny"}');
    expect(JSON.parse(r.text)).toEqual({ a: null, b: [null, null], c: 'x\ny' });
    expect(r.changes).toContain('Escaped line breaks inside strings');
  });

  it('changes nothing in valid JSON', () => {
    expect(repairJson(SAMPLE)).toEqual({ text: SAMPLE, changes: [] });
  });
});

describe('tree', () => {
  const value = { user: { name: 'Ada', tags: ['x', 'y'] }, n: 1 };

  it('flattens only expanded containers, in document order', () => {
    const rows = flatten(value, new Set(['$']));
    expect(rows.map((r) => r.path)).toEqual(['$', '$.user', '$.n']);
    expect(rows[1]).toMatchObject({ depth: 1, key: 'user', kind: 'object', preview: '{2}', size: 2, expanded: false, parent: '$' });

    const open = flatten(value, new Set(['$', '$.user', '$.user.tags']));
    expect(open.map((r) => r.path)).toEqual(['$', '$.user', '$.user.name', '$.user.tags', '$.user.tags[0]', '$.user.tags[1]', '$.n']);
    expect(open[4]).toMatchObject({ key: 0, preview: '"x"', depth: 3 });
  });

  it('shows a root scalar as a single row', () => {
    expect(flatten(42, new Set())).toEqual([expect.objectContaining({ path: '$', kind: 'number', preview: '42' })]);
  });

  it('collects container paths up to a depth', () => {
    expect([...containerPaths(value, 1)].sort()).toEqual(['$', '$.user']);
    expect(containerPaths(value).size).toBe(3);
  });

  it('searches keys and values case-insensitively and returns ancestors', () => {
    const s = search(value, 'ADA');
    expect(s.ordered).toEqual(['$.user.name']);
    expect([...s.ancestors].sort()).toEqual(['$', '$.user']);
    expect(search(value, 'tags').ordered).toEqual(['$.user.tags']);
    expect(search(value, '  ').ordered).toEqual([]);
    expect(search(value, 'zzz').matches.size).toBe(0);
  });

  it('marks matches on rows and truncates long previews', () => {
    const rows = flatten(value, new Set(['$', '$.user']), search(value, 'ada').matches);
    expect(rows.find((r) => r.path === '$.user.name')?.match).toBe(true);
    expect(previewOf('x'.repeat(500), 10)).toHaveLength(10);
  });

  it('keeps a 10k record document cheap while collapsed', () => {
    const r = parseJson(largeSample());
    if (!r.ok) throw new Error();
    expect(flatten(r.value, new Set(['$'])).length).toBe(4);
    expect(search(r.value, 'oslo').ordered.length).toBeGreaterThan(100);
  });
});
