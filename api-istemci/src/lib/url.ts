import type { KeyValue } from './types';

const VAR_SPLIT = /(\{\{\s*[\w.-]+\s*\}\})/;

/** Splits a URL into the part before `?`, the query string and the `#fragment`. Works on URLs with `{{variables}}`. */
export function splitUrl(url: string): { base: string; query: string; hash: string } {
  const hashAt = url.indexOf('#');
  const hash = hashAt >= 0 ? url.slice(hashAt) : '';
  const rest = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const qAt = rest.indexOf('?');
  if (qAt < 0) return { base: rest, query: '', hash };
  return { base: rest.slice(0, qAt), query: rest.slice(qAt + 1), hash };
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part.replace(/\+/g, ' '));
  } catch {
    return part;
  }
}

/** Encodes a query key or value, leaving `{{variables}}` readable. */
export function encodeQueryPart(text: string): string {
  return text
    .split(VAR_SPLIT)
    .map((piece, i) => (i % 2 === 1 ? piece : encodeURIComponent(piece)))
    .join('');
}

export function parseQuery(query: string): KeyValue[] {
  if (!query) return [];
  return query
    .split('&')
    .filter((pair) => pair !== '')
    .map((pair) => {
      const eq = pair.indexOf('=');
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      const value = eq >= 0 ? pair.slice(eq + 1) : '';
      return { key: decode(key), value: decode(value), enabled: true };
    });
}

export function buildQuery(params: KeyValue[]): string {
  return params
    .filter((p) => p.enabled && p.key !== '')
    .map((p) => `${encodeQueryPart(p.key)}=${encodeQueryPart(p.value)}`)
    .join('&');
}

/**
 * The params table after the user typed in the URL bar: enabled rows come from the URL,
 * disabled rows are kept so switching a param off and back on doesn't lose it.
 */
export function paramsFromUrl(url: string, previous: KeyValue[] = []): KeyValue[] {
  const fromUrl = parseQuery(splitUrl(url).query);
  const disabled = previous.filter((p) => !p.enabled && (p.key !== '' || p.value !== ''));
  return [...fromUrl, ...disabled];
}

/** The URL after the user edited the params table. */
export function urlWithParams(url: string, params: KeyValue[]): string {
  const { base, hash } = splitUrl(url);
  const query = buildQuery(params);
  return `${base}${query ? `?${query}` : ''}${hash}`;
}
