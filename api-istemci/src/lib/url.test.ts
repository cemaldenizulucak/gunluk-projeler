import { describe, expect, it } from 'vitest';
import { paramsFromUrl, parseQuery, splitUrl, urlWithParams } from './url';

describe('url helpers', () => {
  it('splits base, query and hash', () => {
    expect(splitUrl('https://a.test/x?q=1&b=2#top')).toEqual({ base: 'https://a.test/x', query: 'q=1&b=2', hash: '#top' });
    expect(splitUrl('{{baseUrl}}/x')).toEqual({ base: '{{baseUrl}}/x', query: '', hash: '' });
  });

  it('decodes query values, including + as space', () => {
    expect(parseQuery('q=hello+world&tag=%C3%A7ay&flag')).toEqual([
      { key: 'q', value: 'hello world', enabled: true },
      { key: 'tag', value: 'çay', enabled: true },
      { key: 'flag', value: '', enabled: true },
    ]);
  });

  it('keeps disabled params when the URL is edited', () => {
    const prev = [
      { key: 'a', value: '1', enabled: true },
      { key: 'debug', value: 'true', enabled: false },
    ];
    expect(paramsFromUrl('https://a.test?a=2', prev)).toEqual([
      { key: 'a', value: '2', enabled: true },
      { key: 'debug', value: 'true', enabled: false },
    ]);
  });

  it('rebuilds the URL from enabled params, encoding values but not {{variables}}', () => {
    const url = urlWithParams('{{baseUrl}}/search?old=1#frag', [
      { key: 'q', value: 'a b&c', enabled: true },
      { key: 'token', value: '{{token}}', enabled: true },
      { key: 'off', value: 'x', enabled: false },
      { key: '', value: 'ignored', enabled: true },
    ]);
    expect(url).toBe('{{baseUrl}}/search?q=a%20b%26c&token={{token}}#frag');
  });

  it('drops the ? when no params are left', () => {
    expect(urlWithParams('https://a.test/x?a=1', [])).toBe('https://a.test/x');
  });
});
