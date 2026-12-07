export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export type StatusTone = 'info' | 'success' | 'redirect' | 'client' | 'server';

export function statusTone(status: number): StatusTone {
  if (status >= 500) return 'server';
  if (status >= 400) return 'client';
  if (status >= 300) return 'redirect';
  if (status >= 200) return 'success';
  return 'info';
}

/** Pretty-prints JSON bodies; any other text is returned unchanged. */
export function prettyBody(body: string, contentType: string): { text: string; isJson: boolean } {
  const looksJson = contentType.includes('json') || /^\s*[[{]/.test(body);
  if (!looksJson || !body.trim()) return { text: body, isJson: false };
  try {
    return { text: JSON.stringify(JSON.parse(body), null, 2), isJson: true };
  } catch {
    return { text: body, isJson: false };
  }
}

export type TokenType = 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct' | 'space';
export interface Token {
  type: TokenType;
  text: string;
}

const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false)\b|\b(null)\b|([{}[\],:])|(\s+)/g;

/** Splits pretty-printed JSON into coloured tokens. Keys are strings followed by a colon. */
export function tokenizeJson(text: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(JSON_TOKEN)) {
    if (m.index > last) tokens.push({ type: 'space', text: text.slice(last, m.index) });
    if (m[1] !== undefined) {
      tokens.push({ type: m[2] ? 'key' : 'string', text: m[1] });
      if (m[2]) tokens.push({ type: 'punct', text: m[2] });
    } else if (m[3] !== undefined) tokens.push({ type: 'number', text: m[3] });
    else if (m[4] !== undefined) tokens.push({ type: 'boolean', text: m[4] });
    else if (m[5] !== undefined) tokens.push({ type: 'null', text: m[5] });
    else if (m[6] !== undefined) tokens.push({ type: 'punct', text: m[6] });
    else tokens.push({ type: 'space', text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ type: 'space', text: text.slice(last) });
  return tokens;
}

export const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};
