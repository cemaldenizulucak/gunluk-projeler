import { identifier, splitStatements, statementAt, tokenize } from './tokenizer';

const texts = (sql: string) => splitStatements(sql).map((s) => s.sql);

describe('splitStatements', () => {
  it('splits on semicolons and ignores empty statements', () => {
    expect(texts('SELECT 1; ;\n SELECT 2 ;')).toEqual(['SELECT 1', 'SELECT 2']);
    expect(texts('  -- only a comment\n')).toEqual([]);
  });

  it('ignores semicolons in strings, quoted names and comments', () => {
    expect(texts(`SELECT 'a;''b' AS "x;y", [c;d] -- e;\n, /* f; */ 1; SELECT 2`)).toHaveLength(2);
  });

  it('keeps a trigger with CASE … END together', () => {
    const trigger = `CREATE TEMP TRIGGER t AFTER INSERT ON a BEGIN
      UPDATE a SET x = CASE WHEN x > 1 THEN 1 ELSE 0 END;
      DELETE FROM b;
    END`;
    expect(texts(`${trigger}; SELECT 1;`)).toEqual([trigger, 'SELECT 1']);
  });

  it('reports positions in the original text', () => {
    const sql = '-- hi\nSELECT 1;\nSELECT 2';
    for (const s of splitStatements(sql)) expect(sql.slice(s.from, s.to)).toBe(s.sql);
  });

  it('survives an unclosed quote', () => {
    expect(texts("SELECT 'abc; SELECT 2")).toEqual(["SELECT 'abc; SELECT 2"]);
  });
});

describe('statementAt', () => {
  const sql = 'SELECT 1;\n\n-- second\nSELECT 2;\n';
  const statements = splitStatements(sql);
  it.each([
    [0, 'SELECT 1'],
    [9, 'SELECT 1'], // right after the semicolon
    [14, 'SELECT 2'], // in the comment above it
    [sql.length, 'SELECT 2'],
  ])('cursor at %i', (cursor, expected) => expect(statementAt(statements, cursor)?.sql).toBe(expected));
});

it('tokenizes words with non-ASCII letters as one token', () => {
  expect(tokenize('SELECT şehir').map((t) => t.text)).toEqual(['SELECT', 'şehir']);
});

it('quotes identifiers only when needed', () => {
  expect(['city', 'order', 'unit price', 'a"b'].map(identifier)).toEqual(['city', '"order"', '"unit price"', '"a""b"']);
});
