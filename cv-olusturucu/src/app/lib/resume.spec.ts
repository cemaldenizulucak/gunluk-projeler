import {
  dateRange,
  emptyResume,
  fileBase,
  formatMonth,
  isEmail,
  isRangeInverted,
  normalizeResume,
  normalizeSettings,
  parseImport,
  parseList,
  sampleResume,
  slugify,
  splitBullets,
  strength,
  toExport,
  toHref,
} from './resume';

describe('dates', () => {
  it('formats YYYY-MM as a short month', () => {
    expect(formatMonth('2024-03')).toBe('Mar 2024');
    expect(formatMonth('2024-13')).toBe('2024-13');
    expect(formatMonth(' 2020 ')).toBe('2020');
  });

  it('builds ranges with Present and missing ends', () => {
    expect(dateRange('2021-06', '2023-03')).toBe('Jun 2021 – Mar 2023');
    expect(dateRange('2021-06', '2023-03', true)).toBe('Jun 2021 – Present');
    expect(dateRange('2021-06', '')).toBe('Jun 2021');
    expect(dateRange('', '')).toBe('');
  });

  it('detects an end before the start only for real months', () => {
    expect(isRangeInverted('2023-05', '2022-01')).toBe(true);
    expect(isRangeInverted('2022-01', '2023-05')).toBe(false);
    expect(isRangeInverted('2023-05', '')).toBe(false);
  });
});

describe('text helpers', () => {
  it('splits bullets and strips markers', () => {
    expect(splitBullets('- one\n\n• two\r\n  * three  ')).toEqual(['one', 'two', 'three']);
  });

  it('parses and de-duplicates lists', () => {
    expect(parseList('TypeScript, angular; Angular\n RxJS ,, ')).toEqual(['TypeScript', 'angular', 'RxJS']);
  });

  it('validates emails and builds links', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
    expect(toHref('github.com/x')).toBe('https://github.com/x');
    expect(toHref('http://x.dev')).toBe('http://x.dev');
    expect(toHref('  ')).toBe('');
  });

  it('slugifies Turkish names for file names', () => {
    expect(slugify('Çağrı Işık Öztürk')).toBe('cagri-isik-ozturk');
    expect(fileBase({ ...emptyResume(), name: 'José Müller' })).toBe('jose-muller-resume');
    expect(fileBase(emptyResume())).toBe('my-resume');
  });
});

describe('import / export', () => {
  it('round-trips an export file with settings', () => {
    const text = toExport(sampleResume(), { template: 'compact', accent: '#0f766e' });
    const r = parseImport(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.resume).toEqual(sampleResume());
      expect(r.settings).toEqual({ template: 'compact', accent: '#0f766e' });
    }
  });

  it('accepts a bare resume object and coerces wrong types', () => {
    const r = parseImport(JSON.stringify({ name: 'Ada', skills: 'A, B', experience: [{ role: 'Dev', bullets: ['x', 'y'], current: 'yes' }, 5] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.settings).toBeNull();
      expect(r.resume.skills).toEqual(['A', 'B']);
      expect(r.resume.experience).toHaveLength(1);
      expect(r.resume.experience[0]).toMatchObject({ role: 'Dev', bullets: 'x\ny', current: false, company: '' });
    }
  });

  it('rejects invalid JSON and unrelated objects with a readable error', () => {
    expect(parseImport('{nope')).toEqual({ ok: false, error: 'This file is not valid JSON.' });
    expect(parseImport('[1,2]').ok).toBe(false);
    const r = parseImport('{"foo": 1}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('No resume fields');
  });

  it('caps list lengths and falls back to default settings', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ role: `R${i}` }));
    expect(normalizeResume({ experience: many }).experience).toHaveLength(12);
    expect(normalizeSettings({ template: 'fancy', accent: 'red' })).toEqual({ template: 'modern', accent: '#4f46e5' });
  });
});

describe('strength', () => {
  it('scores an empty resume at 0 and the sample at 100', () => {
    expect(strength(emptyResume()).score).toBe(0);
    const s = strength(sampleResume());
    expect(s.score).toBe(100);
    expect(s.checks.every((c) => c.done)).toBe(true);
  });

  it('asks for measurable results when bullets have no numbers', () => {
    const r = sampleResume();
    r.experience = [{ ...r.experience[0], bullets: 'Built things\nFixed bugs' }];
    const s = strength(r);
    expect(s.checks.find((c) => c.id === 'numbers')?.done).toBe(false);
    expect(s.score).toBe(85);
  });
});
