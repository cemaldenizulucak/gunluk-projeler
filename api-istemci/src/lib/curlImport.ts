import { emptyRow, METHODS, type KeyValue, type Method, type RequestDraft } from './types';
import { paramsFromUrl } from './url';

export class CurlParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CurlParseError';
  }
}

/** Splits a shell command into words: handles 'single', "double" quotes, backslash escapes and line continuations. */
export function tokenize(command: string): string[] {
  const text = command.replace(/\\\r?\n/g, ' ');
  const words: string[] = [];
  let word = '';
  let inWord = false;
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quote === "'") {
      if (c === "'") quote = null;
      else word += c;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === '\\' && i + 1 < text.length && '"\\$`'.includes(text[i + 1]!)) word += text[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
    } else if (c === '\\' && i + 1 < text.length) {
      word += text[++i];
      inWord = true;
    } else if (/\s/.test(c)) {
      if (inWord) words.push(word);
      word = '';
      inWord = false;
    } else {
      word += c;
      inWord = true;
    }
  }
  if (quote) throw new CurlParseError('A quote is not closed.');
  if (inWord) words.push(word);
  return words;
}

const DATA_FLAGS = new Set(['-d', '--data', '--data-raw', '--data-binary', '--data-ascii', '--json']);
const IGNORED_WITH_VALUE = new Set(['-o', '--output', '--max-time', '-m', '--connect-timeout', '-w', '--write-out']);

/** Turns a `curl …` command (as copied from browser dev tools or API docs) into a request draft. */
export function parseCurl(command: string): RequestDraft {
  const words = tokenize(command.trim().replace(/^\$\s*/, ''));
  if (words[0] !== 'curl') throw new CurlParseError('The command must start with curl.');

  let method: Method | null = null;
  let url = '';
  const headers: KeyValue[] = [];
  const bodies: string[] = [];
  let isJsonFlag = false;

  const addHeader = (line: string) => {
    const colon = line.indexOf(':');
    if (colon <= 0) return;
    headers.push({ key: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim(), enabled: true });
  };

  for (let i = 1; i < words.length; i++) {
    let w = words[i]!;
    let inline: string | undefined;
    if (w.startsWith('--') && w.includes('=')) {
      inline = w.slice(w.indexOf('=') + 1);
      w = w.slice(0, w.indexOf('='));
    }
    const value = () => {
      if (inline !== undefined) return inline;
      const next = words[++i];
      if (next === undefined) throw new CurlParseError(`${w} needs a value.`);
      return next;
    };

    if (w === '-X' || w === '--request') {
      const m = value().toUpperCase();
      if (!(METHODS as readonly string[]).includes(m)) throw new CurlParseError(`Unsupported method ${m}.`);
      method = m as Method;
    } else if (w === '-H' || w === '--header') addHeader(value());
    else if (DATA_FLAGS.has(w)) {
      if (w === '--json') isJsonFlag = true;
      bodies.push(value());
    } else if (w === '-A' || w === '--user-agent') addHeader(`User-Agent: ${value()}`);
    else if (w === '-b' || w === '--cookie') addHeader(`Cookie: ${value()}`);
    else if (w === '-e' || w === '--referer') addHeader(`Referer: ${value()}`);
    else if (w === '-u' || w === '--user') addHeader(`Authorization: Basic ${btoa(value())}`);
    else if (w === '-I' || w === '--head') method = 'HEAD';
    else if (w === '--url') url = value();
    else if (IGNORED_WITH_VALUE.has(w)) value();
    else if (w.startsWith('-'))
      continue; // -s, -L, --compressed, … change nothing here
    else if (!url) url = w;
  }

  if (!url) throw new CurlParseError('No URL found in the command.');
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

  const body = bodies.join('&');
  if (isJsonFlag) {
    if (!headers.some((h) => h.key.toLowerCase() === 'content-type'))
      headers.push({ key: 'Content-Type', value: 'application/json', enabled: true });
    if (!headers.some((h) => h.key.toLowerCase() === 'accept')) headers.push({ key: 'Accept', value: 'application/json', enabled: true });
  }
  const contentType = headers.find((h) => h.key.toLowerCase() === 'content-type')?.value ?? '';
  let bodyType: RequestDraft['bodyType'] = 'none';
  let prettyBody = body;
  if (body) {
    try {
      prettyBody = JSON.stringify(JSON.parse(body), null, 2);
      bodyType = 'json';
    } catch {
      bodyType = contentType.includes('json') ? 'json' : 'text';
    }
  }

  return {
    method: method ?? (body ? 'POST' : 'GET'),
    url,
    params: paramsFromUrl(url),
    headers: headers.length ? headers : [emptyRow()],
    bodyType,
    body: prettyBody,
  };
}
