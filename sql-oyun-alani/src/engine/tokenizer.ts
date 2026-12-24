export type TokenKind = 'word' | 'quoted' | 'string' | 'number' | 'punct' | 'comment';

export interface Token {
  kind: TokenKind;
  text: string;
  from: number;
  to: number;
}

const WORD_START = /[\p{L}_]/u;
const WORD = /[\p{L}\p{N}_$]/u;

/** End of a quoted run starting at `from`; a doubled closing quote is an escape. */
function quotedEnd(sql: string, from: number, close: string): number {
  let i = from + 1;
  while (i < sql.length) {
    if (sql[i] === close) {
      if (close !== ']' && sql[i + 1] === close) i += 2;
      else return i + 1;
    } else i++;
  }
  return sql.length;
}

/** Splits SQL into tokens, skipping whitespace. Never throws: an unclosed quote runs to the end. */
export function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const from = i;
    let kind: TokenKind;
    if (ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      i = end < 0 ? sql.length : end;
      kind = 'comment';
    } else if (ch === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end < 0 ? sql.length : end + 2;
      kind = 'comment';
    } else if (ch === "'") {
      i = quotedEnd(sql, i, "'");
      kind = 'string';
    } else if (ch === '"' || ch === '`' || ch === '[') {
      i = quotedEnd(sql, i, ch === '[' ? ']' : ch);
      kind = 'quoted';
    } else if (WORD_START.test(ch)) {
      while (i < sql.length && WORD.test(sql[i]!)) i++;
      kind = 'word';
    } else if (/[0-9]/.test(ch)) {
      while (i < sql.length && /[0-9a-zA-Z_.]/.test(sql[i]!)) i++;
      kind = 'number';
    } else {
      i++;
      kind = 'punct';
    }
    tokens.push({ kind, text: sql.slice(from, i), from, to: i });
  }
  return tokens;
}

export interface Statement {
  sql: string;
  /** First real token. */
  from: number;
  /** End of the last token, without the semicolon. */
  to: number;
  /** End including the semicolon. */
  end: number;
}

const isWord = (token: Token | undefined, word: string) => token?.kind === 'word' && token.text.toUpperCase() === word;

function startsTrigger(tokens: Token[]): boolean {
  if (!isWord(tokens[0], 'CREATE')) return false;
  const next = isWord(tokens[1], 'TEMP') || isWord(tokens[1], 'TEMPORARY') ? tokens[2] : tokens[1];
  return isWord(next, 'TRIGGER');
}

/**
 * Splits a script into statements. Semicolons inside strings and comments do not count, and a trigger
 * only ends at `; END ;`, the same rule SQLite's own shell uses, so CASE … END in a body is safe.
 */
export function splitStatements(sql: string): Statement[] {
  const statements: Statement[] = [];
  let current: Token[] = [];
  const flush = (end: number) => {
    const first = current[0];
    const last = current.at(-1);
    if (first && last) {
      statements.push({ sql: sql.slice(first.from, last.to), from: first.from, to: last.to, end });
    }
    current = [];
  };
  for (const token of tokenize(sql)) {
    if (token.kind === 'comment') continue;
    if (token.text === ';') {
      const insideTrigger = startsTrigger(current) && !(isWord(current.at(-1), 'END') && current.at(-2)?.text === ';');
      if (!insideTrigger) {
        flush(token.to);
        continue;
      }
    }
    current.push(token);
  }
  flush(current.at(-1)?.to ?? sql.length);
  return statements;
}

/** The statement the cursor belongs to: the one it is in or just after, otherwise the next one. */
export function statementAt(statements: Statement[], cursor: number): Statement | undefined {
  return statements.find((statement) => cursor <= statement.end) ?? statements.at(-1);
}

const PLAIN_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED = new Set(
  'ADD ALL ALTER AND AS BETWEEN BY CASE CHECK COLLATE COMMIT CONSTRAINT CREATE CROSS DEFAULT DELETE DESC DISTINCT DROP ELSE ESCAPE EXCEPT EXISTS FOREIGN FROM FULL GROUP HAVING IN INDEX INNER INSERT INTERSECT INTO IS JOIN LEFT LIMIT NATURAL NOT NULL ON OR ORDER OUTER PRIMARY REFERENCES RETURNING RIGHT SELECT SET TABLE THEN TO TRANSACTION UNION UNIQUE UPDATE USING VALUES WHEN WHERE'.split(' '),
);

export const alwaysQuote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** Quotes a name only when it needs it, for SQL that people will read. */
export function identifier(name: string): string {
  return PLAIN_IDENTIFIER.test(name) && !RESERVED.has(name.toUpperCase()) ? name : alwaysQuote(name);
}
