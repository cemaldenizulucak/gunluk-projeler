import { CHALLENGES } from '../data/challenges';
import { STARTERS } from '../data/starters';
import { createEngine } from '../test/direct';
import { closest, editDistance } from './errors';
import { ROW_LIMIT } from './limits';
import { splitStatements } from './tokenizer';
import type { SqlEngine } from './engine';

let engine: SqlEngine;
beforeEach(() => {
  engine = createEngine();
  engine.open({ bytes: null });
});
afterEach(() => engine.close());

const run = (sql: string) => engine.run(splitStatements(sql));
const rows = (sql: string) => run(sql).results.at(-1)?.rows;

describe('running statements', () => {
  it('returns a result per statement', () => {
    const { results, error } = run('CREATE TABLE t (a, b); INSERT INTO t VALUES (1, NULL), (2, \'x\'); SELECT * FROM t; UPDATE t SET a = 0 WHERE a > 5');
    expect(error).toBeNull();
    expect(results.map((r) => [r.kind, r.changes])).toEqual([['ok', 0], ['change', 2], ['rows', 0], ['change', 0]]);
    expect(results[2]).toMatchObject({ columns: ['a', 'b'], rows: [[1, null], [2, 'x']] });
  });

  it('keeps columns with the same name, big integers and blobs', () => {
    expect(rows("SELECT 1 AS a, 2 AS a, 9007199254740993, x'00ff'")).toEqual([[1, 2, 9007199254740993n, new Uint8Array([0, 255])]]);
  });

  it('stops reading at the row limit', () => {
    const result = run('WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT x FROM n').results[0]!;
    expect(result.rows).toHaveLength(ROW_LIMIT);
    expect(result.truncated).toBe(true);
  });

  it('keeps the results before an error and stops there', () => {
    const { results, error } = run('SELECT 1; SELECT nope; SELECT 3');
    expect(results).toHaveLength(1);
    expect(error).toMatchObject({ message: 'no such column: nope', from: 17, to: 21 });
  });

  it('enforces foreign keys', () => {
    expect(run('CREATE TABLE a (id INTEGER PRIMARY KEY); CREATE TABLE b (a_id REFERENCES a (id)); INSERT INTO b VALUES (1)').error?.message).toBe('FOREIGN KEY constraint failed');
  });
});

describe('snapshots', () => {
  it('are taken only after a change, and restore the data', () => {
    expect(run('SELECT 1').snapshot).toBeNull();
    const { snapshot } = run('CREATE TABLE t (a); INSERT INTO t VALUES (7)');
    expect(run('SELECT * FROM t').snapshot).toBeNull();
    engine.open({ bytes: snapshot });
    expect(rows('SELECT a FROM t')).toEqual([[7]]);
  });

  it('wait for the end of a transaction', () => {
    run('CREATE TABLE t (a)');
    expect(run('BEGIN; INSERT INTO t VALUES (1)')).toMatchObject({ snapshot: null, inTransaction: true });
    expect(() => engine.exportFile()).toThrow('transaction is open');
    const done = run('COMMIT');
    expect(done.inTransaction).toBe(false);
    expect(done.snapshot).not.toBeNull();
  });

  it('do not lose temporary tables or settings', () => {
    run('CREATE TEMP TABLE tmp (a); CREATE TABLE t (a); INSERT INTO t VALUES (1)');
    expect(rows('SELECT count(*) FROM tmp')).toEqual([[0]]);
    expect(rows('PRAGMA foreign_keys')).toEqual([[1]]);
  });
});

it('keeps the current database when a file is not a database', () => {
  run('CREATE TABLE t (a)');
  expect(() => engine.open({ bytes: new TextEncoder().encode('definitely not a database file, sorry'.repeat(40)) })).toThrow('not a database');
  expect(rows('SELECT count(*) FROM t')).toEqual([[0]]);
});

describe('schema', () => {
  it('describes tables, keys, indexes and views', () => {
    const { schema } = engine.open({ sample: 'coffee' });
    const items = schema.tables.find((t) => t.name === 'order_items')!;
    expect(items.columns.filter((c) => c.pk).map((c) => c.name)).toEqual(['order_id', 'coffee_id']);
    expect(items.columns[0]!.ref).toEqual({ table: 'orders', column: 'id' });
    expect(schema.tables.at(-1)).toMatchObject({ name: 'order_totals', kind: 'view', rowCount: null });
    const after = run('CREATE UNIQUE INDEX i ON coffees (name, origin)').schema;
    expect(after.tables.find((t) => t.name === 'coffees')!.indexes).toEqual([{ name: 'i', unique: true, columns: ['name', 'origin'] }]);
  });
  it('survives odd names and broken views', () => {
    const { schema } = run('CREATE TABLE "a ""b" (x); CREATE VIEW v AS SELECT * FROM missing');
    expect(schema.tables.map((t) => [t.name, t.columns.length])).toEqual([['a "b', 1], ['v', 0]]);
  });
});

describe('error positions', () => {
  beforeEach(() => void engine.open({ sample: 'coffee' }));
  const locate = (sql: string) => {
    const { error } = run(sql);
    return { at: error?.from === undefined ? null : sql.slice(error.from, error.to), from: error?.from, suggestion: error?.suggestion };
  };
  it.each([
    ['SELECT * FORM coffees', 'FORM', 'Did you mean FROM?'],
    ['SELECT name FORM coffees', 'FORM', 'Did you mean FROM?'], // SQLite reports "coffees" here
    ['SELCT 1', 'SELCT', 'Did you mean SELECT?'],
    ['SELECT nmae FROM coffees', 'nmae', 'Did you mean name?'],
    ['SELECT c.prce FROM coffees c', 'prce', 'Did you mean price?'],
    ['SELECT 1 FROM cofees', 'cofees', 'Did you mean coffees?'],
    ['SELECT conut(*) FROM coffees', 'conut', 'Did you mean count?'],
    ["SELECT 'abc", "'abc", 'This quote is never closed.'],
    ['SELECT name FROM coffees WHERE', 'WHERE', 'The statement ends too early. Check for a missing value or closing bracket.'],
  ])('%s', (sql, at, suggestion) => expect(locate(sql)).toMatchObject({ at, suggestion }));

  it('picks the right one of several equal tokens', () => {
    const sql = 'SELECT (1), (2) FROM coffees WHERE id IN (1,) AND (3)';
    expect(locate(sql)).toMatchObject({ at: ')', from: sql.indexOf(',)') + 1 });
  });

  it('counts a swap of letters as one edit and ignores distant words', () => {
    expect(editDistance('form', 'from')).toBe(1);
    expect(closest('banana', ['name', 'price'])).toBeUndefined();
  });
});

describe('explain', () => {
  it('shows the effect of an index', () => {
    engine.open({ sample: 'coffee' });
    const query = { sql: 'SELECT * FROM orders WHERE customer_id = 1', from: 0 };
    expect(engine.explain(query).plan[0]!.detail).toBe('SCAN orders');
    run('CREATE INDEX i ON orders (customer_id)');
    expect(engine.explain(query).plan[0]!.detail).toContain('USING INDEX i');
    expect(engine.explain({ sql: 'SELECT * FROM nope', from: 5 }).error).toMatchObject({ from: 19 });
  });
});

describe('CSV import', () => {
  const options = { table: 'my data', delimiter: ';', hasHeader: true, columns: [{ name: 'city', type: 'TEXT' as const }, { name: 'avg', type: 'REAL' as const }], replace: false };
  it('creates a typed table and takes a snapshot', () => {
    const result = engine.importCsv('city;avg\nIzmir;1,5\nGhent;\n', options);
    expect(result).toMatchObject({ inserted: 2, inTransaction: false });
    expect(result.snapshot).not.toBeNull();
    expect(rows('SELECT city, avg, typeof(avg) FROM "my data"')).toEqual([['Izmir', 1.5, 'real'], ['Ghent', null, 'null']]);
  });
  it('replaces only when asked, and a failure changes nothing', () => {
    engine.importCsv('city;avg\nIzmir;1\n', options);
    expect(() => engine.importCsv('city;avg\nOslo;2\n', options)).toThrow('already exists');
    expect(rows('SELECT city FROM "my data"')).toEqual([['Izmir']]);
    engine.importCsv('city;avg\nOslo;2\n', { ...options, replace: true });
    expect(rows('SELECT city FROM "my data"')).toEqual([['Oslo']]);
  });
});

describe('sample data', () => {
  it('is the same every time', () => {
    const query = 'SELECT count(*), round(sum(total), 2) FROM order_totals';
    engine.open({ sample: 'coffee' });
    const first = rows(query);
    engine.open({ sample: 'coffee' });
    expect(rows(query)).toEqual(first);
    expect(run('PRAGMA foreign_key_check').results[0]!.rows).toEqual([]);
  });
  it('starts with queries that work', () => {
    for (const db of ['coffee', 'bikes', 'own'] as const) {
      engine.open(db === 'own' ? { bytes: null } : { sample: db });
      const sql = STARTERS[db].split('-- This one never ends')[0]!;
      expect(run(sql).error).toBeNull();
    }
  });
});

describe('practice tasks', () => {
  it.each(CHALLENGES.map((c) => [c.id, c] as const))('%s has a solution that passes and is not empty', (_, challenge) => {
    engine.open({ sample: challenge.db });
    const { verdict, result } = engine.check({ sql: challenge.solution, from: 0 }, challenge.solution, challenge.ordered);
    expect(verdict?.pass).toBe(true);
    expect(result!.rows.length).toBeGreaterThan(1);
  });

  it('cannot change data while checking, and can afterwards', () => {
    engine.open({ sample: 'coffee' });
    const { error } = engine.check({ sql: 'DELETE FROM reviews', from: 0 }, 'SELECT 1', false);
    expect(error?.message).toContain('readonly');
    expect(run('DELETE FROM reviews').error).toBeNull();
  });
});
