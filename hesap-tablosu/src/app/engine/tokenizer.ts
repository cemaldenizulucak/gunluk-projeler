import { CellError, ERROR_CODES } from './values';

export type TokenKind = 'number' | 'string' | 'ref' | 'name' | 'op' | 'error' | 'space' | 'unknown';

export interface Token {
  kind: TokenKind;
  text: string;
  start: number;
  end: number;
}

const RULES: [TokenKind, RegExp][] = [
  ['space', /\s+/y],
  ['error', new RegExp(ERROR_CODES.map((c) => c.replace(/[/?]/g, '\\$&')).join('|'), 'y')],
  ['number', /(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy],
  ['string', /"(?:[^"]|"")*"/y],
  // An open quote swallows the rest, so half-typed text is never taken for names or cells.
  ['unknown', /"[\s\S]*/y],
  // A name followed by "(" is a function, so LOG10(…) is not read as cell LOG10.
  ['ref', /\$?[A-Za-z]{1,3}\$?[1-9]\d{0,6}(?![\w.(])/y],
  ['name', /[A-Za-z_][\w.]*/y],
  ['op', /<=|>=|<>|[-+*/^&=<>%(),;:]/y],
];

/** Splits formula text (without the leading "=") into tokens. Never throws, so it also works while typing. */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < source.length) {
    let kind: TokenKind = 'unknown';
    let text = source[pos];
    for (const [k, rule] of RULES) {
      rule.lastIndex = pos;
      const m = rule.exec(source);
      if (m) {
        kind = k;
        text = m[0];
        break;
      }
    }
    tokens.push({ kind, text, start: pos, end: pos + text.length });
    pos += text.length;
  }
  return tokens;
}

export function syntaxError(message: string): CellError {
  return new CellError('#ERROR!', message);
}
