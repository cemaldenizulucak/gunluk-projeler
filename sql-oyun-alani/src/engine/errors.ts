import { tokenize, type Token } from './tokenizer';
import type { Schema, SqlError } from './types';

const KEYWORDS =
  'SELECT FROM WHERE GROUP ORDER HAVING LIMIT OFFSET JOIN INNER LEFT OUTER CROSS UNION INTERSECT EXCEPT INSERT INTO VALUES UPDATE DELETE CREATE TABLE INDEX VIEW TRIGGER DROP ALTER DISTINCT BETWEEN EXISTS WITH RECURSIVE OVER PARTITION RETURNING CASE WHEN THEN ELSE'.split(
    ' ',
  );
const FUNCTIONS =
  'abs avg coalesce count date datetime dense_rank first_value group_concat iif ifnull instr julianday lag last_value lead length lower max min ntile nullif printf rank replace round row_number sqrt strftime substr sum total trim typeof unixepoch upper'.split(
    ' ',
  );

/** Edit distance where swapping two neighbouring letters counts as one edit (FORM → FROM). */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, d[i - 2]![j - 2]! + 1);
      d[i]![j] = best;
    }
  }
  return d[a.length]![b.length]!;
}

export function closest(word: string, candidates: Iterable<string>): string | undefined {
  const target = word.toLowerCase();
  const limit = target.length <= 4 ? 1 : target.length <= 7 ? 2 : 3;
  let best: string | undefined;
  let bestDistance = limit + 1;
  for (const candidate of candidates) {
    const distance = editDistance(target, candidate.toLowerCase());
    if (distance > 0 && distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

const unquote = (token: Token) => (token.kind === 'quoted' ? token.text.slice(1, -1) : token.text);
const didYouMean = (name: string | undefined) => (name ? `Did you mean ${name}?` : undefined);

/**
 * SQLite says what went wrong but not where. For a syntax error every occurrence of the reported token
 * is a suspect, so each one is tested by preparing the text only up to that token: the parser reads left
 * to right, so a good prefix reports "incomplete input" and the first bad one repeats the original error.
 *
 * `prepare` returns the error message SQLite gives for a piece of SQL, or null when it is valid.
 */
export function explainError(
  message: string,
  sql: string,
  schema: Schema,
  prepare: (sql: string) => string | null,
): SqlError {
  const tokens = tokenize(sql).filter((token) => token.kind !== 'comment');
  const at = (token: Token | undefined) => (token ? { from: token.from, to: token.to } : {});

  const near = /^near "([\s\S]*)": syntax error$/.exec(message);
  if (near) {
    const index = tokens.findIndex((token) => token.text === near[1] && prepare(sql.slice(0, token.to)) === message);
    const names = new Set(schema.tables.flatMap((t) => [t.name, ...t.columns.map((c) => c.name)]).map((n) => n.toLowerCase()));
    // The typo is either the reported word or the one before it: in "SELECT a FORM t", FORM reads as an alias.
    for (const suspect of [tokens[index], tokens[index - 1]]) {
      if (suspect?.kind !== 'word' || suspect.text.length < 3) continue;
      if (KEYWORDS.includes(suspect.text.toUpperCase()) || names.has(suspect.text.toLowerCase())) continue;
      const keyword = closest(suspect.text, KEYWORDS);
      if (keyword) return { message, ...at(suspect), suggestion: didYouMean(keyword) };
    }
    return { message, ...at(tokens[index]) };
  }

  if (message === 'incomplete input') {
    return { message, ...at(tokens.at(-1)), suggestion: 'The statement ends too early. Check for a missing value or closing bracket.' };
  }

  const missing = /^(no such column|no such table|no such function|ambiguous column name): (.+)$/.exec(message);
  if (missing) {
    const path = missing[2]!.split('.');
    const name = path.at(-1)!;
    const matches = (token: Token | undefined, text: string) =>
      (token?.kind === 'word' || token?.kind === 'quoted') && unquote(token).toLowerCase() === text.toLowerCase();
    const token = tokens.find(
      (candidate, i) =>
        matches(candidate, name) && (path.length === 1 || (tokens[i - 1]?.text === '.' && matches(tokens[i - 2], path.at(-2)!))),
    ) ?? tokens.find((candidate) => matches(candidate, name));
    let suggestion: string | undefined;
    if (missing[1] === 'no such table') suggestion = didYouMean(closest(name, schema.tables.map((t) => t.name)));
    else if (missing[1] === 'no such function') suggestion = didYouMean(closest(name, FUNCTIONS));
    else if (missing[1] === 'no such column') suggestion = didYouMean(closest(name, new Set(schema.tables.flatMap((t) => t.columns.map((c) => c.name)))));
    else suggestion = 'More than one table has this column. Put the table name in front of it.';
    return { message, ...at(token), ...(suggestion ? { suggestion } : {}) };
  }

  const unrecognized = /^unrecognized token: "([\s\S]*)"$/.exec(message);
  if (unrecognized) {
    const from = sql.indexOf(unrecognized[1]!);
    const unclosed = /^['"`[]/.test(unrecognized[1]!);
    return { message, ...(from >= 0 ? { from, to: from + unrecognized[1]!.length } : {}), ...(unclosed ? { suggestion: 'This quote is never closed.' } : {}) };
  }
  return { message };
}
