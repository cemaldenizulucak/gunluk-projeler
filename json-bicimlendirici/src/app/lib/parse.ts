/**
 * A small, strict JSON parser (RFC 8259) that reports *where* it failed.
 *
 * `JSON.parse` error messages differ between browsers and often only give a
 * character offset. This recursive-descent parser gives every error a line,
 * a column and a human sentence ("Expected ',' or '}' after a property value"),
 * which the UI uses to jump to the exact spot in the editor.
 */

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface ParseError {
  message: string;
  /** 0-based character offset in the input. */
  offset: number;
  /** 1-based line. */
  line: number;
  /** 1-based column. */
  column: number;
}

export type ParseResult =
  | { ok: true; value: JsonValue; duplicateKeys: string[] }
  | { ok: false; error: ParseError };

export function lineColumn(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lastBreak = -1;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastBreak = i;
    }
  }
  return { line, column: offset - lastBreak };
}

/** Offset of the first character of a 1-based line. */
export function lineStart(text: string, line: number): number {
  let offset = 0;
  for (let l = 1; l < line; l++) {
    const next = text.indexOf('\n', offset);
    if (next === -1) return text.length;
    offset = next + 1;
  }
  return offset;
}

class Fail extends Error {
  constructor(
    readonly reason: string,
    readonly at: number,
  ) {
    super(reason);
  }
}

const describe = (ch: string | undefined): string => {
  if (ch === undefined) return 'end of input';
  if (ch === '\n') return 'a line break';
  if (ch === '\t') return 'a tab';
  if (ch === "'") return "a single quote (JSON strings need double quotes)";
  if (ch === '/') return "'/' (comments are not allowed in JSON)";
  return `'${ch}'`;
};

export function parseJson(text: string): ParseResult {
  let i = 0;
  const duplicateKeys: string[] = [];

  const ws = () => {
    while (i < text.length) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  };

  const fail = (reason: string, at = i): never => {
    throw new Fail(reason, at);
  };

  const value = (path: string): JsonValue => {
    ws();
    const ch = text[i];
    switch (ch) {
      case '{':
        return object(path);
      case '[':
        return array(path);
      case '"':
        return string();
      case 't':
        return literal('true', true);
      case 'f':
        return literal('false', false);
      case 'n':
        return literal('null', null);
      case undefined:
        return fail('Unexpected end of input, expected a value');
      default:
        if (ch === '-' || (ch >= '0' && ch <= '9')) return number();
        if (ch === "'") return fail('Strings must use double quotes, not single quotes');
        if (ch === '/') return fail('Comments are not allowed in JSON');
        if (/[A-Za-z]/.test(ch)) return unknownWord();
        if (ch === ']' || ch === '}') return fail(`Unexpected ${describe(ch)}, expected a value (trailing comma?)`);
        return fail(`Unexpected ${describe(ch)}, expected a value`);
    }
  };

  const literal = <T extends JsonValue>(word: string, result: T): T => {
    if (text.startsWith(word, i)) {
      i += word.length;
      return result;
    }
    return unknownWord();
  };

  const unknownWord = (): never => {
    const start = i;
    while (i < text.length && /[A-Za-z]/.test(text[i])) i++;
    const got = text.slice(start, i);
    const hint =
      got === 'True' || got === 'False' || got === 'None'
        ? ` (use ${got === 'None' ? 'null' : got.toLowerCase()})`
        : got === 'undefined' || got === 'NaN'
          ? ' (not valid JSON, use null)'
          : '';
    return fail(`Unknown word '${got || text[start]}'${hint}`, start);
  };

  const number = (): number => {
    const start = i;
    if (text[i] === '-') i++;
    if (text[i] === '0') {
      i++;
      if (text[i] >= '0' && text[i] <= '9') fail('Numbers cannot have leading zeros', start);
    } else if (text[i] >= '1' && text[i] <= '9') {
      while (text[i] >= '0' && text[i] <= '9') i++;
    } else {
      fail('Expected a digit after the minus sign');
    }
    if (text[i] === '.') {
      i++;
      if (!(text[i] >= '0' && text[i] <= '9')) fail('Expected a digit after the decimal point');
      while (text[i] >= '0' && text[i] <= '9') i++;
    }
    if (text[i] === 'e' || text[i] === 'E') {
      i++;
      if (text[i] === '+' || text[i] === '-') i++;
      if (!(text[i] >= '0' && text[i] <= '9')) fail('Expected a digit in the exponent');
      while (text[i] >= '0' && text[i] <= '9') i++;
    }
    return Number(text.slice(start, i));
  };

  const string = (): string => {
    const start = i;
    i++; // opening quote
    let out = '';
    let chunk = i;
    for (;;) {
      if (i >= text.length) fail('Unterminated string', start);
      const c = text.charCodeAt(i);
      if (c === 34) {
        out += text.slice(chunk, i);
        i++;
        return out;
      }
      if (c === 92) {
        out += text.slice(chunk, i);
        const esc = text[i + 1];
        const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (esc === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('Invalid \\u escape, expected 4 hex digits');
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (esc !== undefined && esc in map) {
          out += map[esc];
          i += 2;
        } else {
          fail(`Invalid escape '\\${esc ?? ''}'`);
        }
        chunk = i;
        continue;
      }
      if (c < 32) fail(c === 10 ? 'Line break inside a string (use \\n)' : 'Control character inside a string');
      i++;
    }
  };

  const array = (path: string): JsonValue[] => {
    i++;
    const out: JsonValue[] = [];
    ws();
    if (text[i] === ']') {
      i++;
      return out;
    }
    for (;;) {
      out.push(value(`${path}[${out.length}]`));
      ws();
      if (text[i] === ',') {
        i++;
        ws();
        if (text[i] === ']') fail('Trailing comma before ]');
        continue;
      }
      if (text[i] === ']') {
        i++;
        return out;
      }
      fail(`Expected ',' or ']' after an array item, found ${describe(text[i])}`);
    }
  };

  const object = (path: string): { [key: string]: JsonValue } => {
    i++;
    const out: { [key: string]: JsonValue } = {};
    ws();
    if (text[i] === '}') {
      i++;
      return out;
    }
    for (;;) {
      ws();
      if (text[i] !== '"') {
        if (text[i] === '}') fail('Trailing comma before }');
        if (text[i] === "'") fail('Property names must use double quotes, not single quotes');
        fail(`Expected a property name in double quotes, found ${describe(text[i])}`);
      }
      const key = string();
      ws();
      if (text[i] !== ':') fail(`Expected ':' after property name "${key}"`);
      i++;
      const childPath = childPathOf(path, key);
      if (Object.prototype.hasOwnProperty.call(out, key)) duplicateKeys.push(childPath);
      const v = value(childPath);
      // defineProperty keeps "__proto__" as a normal key instead of changing the prototype.
      Object.defineProperty(out, key, { value: v, enumerable: true, writable: true, configurable: true });
      ws();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === '}') {
        i++;
        return out;
      }
      fail(`Expected ',' or '}' after a property value, found ${describe(text[i])}`);
    }
  };

  try {
    ws();
    if (i >= text.length) fail('The input is empty');
    const result = value('$');
    ws();
    if (i < text.length) fail(`Unexpected ${describe(text[i])} after the end of the JSON value`);
    return { ok: true, value: result, duplicateKeys };
  } catch (e) {
    if (e instanceof Fail) {
      const at = Math.min(e.at, text.length);
      return { ok: false, error: { message: e.reason, offset: at, ...lineColumn(text, at) } };
    }
    if (e instanceof RangeError) {
      return { ok: false, error: { message: 'The JSON is nested too deeply to display', offset: i, ...lineColumn(text, i) } };
    }
    throw e;
  }
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** JSONPath of a child: `$.name`, `$["first name"]` or `$[3]`. */
export function childPathOf(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`;
  return IDENT.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}
