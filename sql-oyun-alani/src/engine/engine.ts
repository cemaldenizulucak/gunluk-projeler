import type { Database, SqlJsStatic } from 'sql.js';
import { SAMPLES } from '../data/samples';
import { compareResults } from './compare';
import { convert, inspectCsv, parseCsv } from './csv';
import { explainError } from './errors';
import { ROW_LIMIT } from './limits';
import { alwaysQuote, tokenize } from './tokenizer';
import type {
  CheckOutcome,
  CsvImport,
  DbSource,
  DbState,
  PlanRow,
  Row,
  RunOutcome,
  Schema,
  SqlError,
  SqlValue,
  StatementInput,
  StatementResult,
  TableInfo,
} from './types';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** sql.js can return 64-bit integers as BigInt; keep those only where a number would lose digits. */
function tidy(value: SqlValue): SqlValue {
  if (typeof value !== 'bigint') return value;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : value;
}

/** One open SQLite database. Synchronous and free of browser APIs, so tests can use it directly. */
export class SqlEngine {
  private readonly sql: SqlJsStatic;
  private db: Database;
  private changesAtSnapshot = 0;
  private schemaAtSnapshot = 0;

  constructor(sql: SqlJsStatic) {
    this.sql = sql;
    this.db = new sql.Database();
  }

  open(source: DbSource): DbState {
    const next = new this.sql.Database('bytes' in source ? source.bytes : null);
    try {
      next.exec('SELECT count(*) FROM sqlite_schema'); // SQLite opens lazily: this is what rejects a non-database
      if ('sample' in source) SAMPLES[source.sample].build(next);
      next.exec('PRAGMA foreign_keys = ON');
    } catch (error) {
      next.close();
      throw error;
    }
    this.db.close();
    this.db = next;
    this.markClean();
    return { schema: this.schema(), snapshot: null, inTransaction: false };
  }

  run(statements: StatementInput[]): RunOutcome {
    const started = performance.now();
    const results: StatementResult[] = [];
    let error: SqlError | null = null;
    for (const statement of statements) {
      try {
        results.push(this.execute(statement.sql));
      } catch (cause) {
        error = this.locate(cause, statement);
        break;
      }
    }
    return { results, error, ms: performance.now() - started, ...this.state() };
  }

  explain(statement: StatementInput): { plan: PlanRow[]; error: SqlError | null } {
    try {
      const { rows } = this.execute(`EXPLAIN QUERY PLAN ${statement.sql}`);
      return { plan: rows.map((row) => ({ id: Number(row[0]), parent: Number(row[1]), detail: String(row[3]) })), error: null };
    } catch (cause) {
      return { plan: [], error: this.locate(cause, statement) };
    }
  }

  /** Runs an answer and the model solution on the same data, with writes switched off. */
  check(statement: StatementInput, solution: string, ordered: boolean): CheckOutcome {
    this.db.exec('PRAGMA query_only = ON');
    try {
      let result: StatementResult;
      try {
        result = this.execute(statement.sql);
      } catch (cause) {
        return { result: null, error: this.locate(cause, statement), verdict: null };
      }
      try {
        return { result, error: null, verdict: compareResults(this.execute(solution), result, ordered) };
      } catch {
        return { result, error: null, verdict: { pass: false, message: 'The sample tables have changed, so this cannot be checked. Reset the database and try again.' } };
      }
    } finally {
      this.db.exec('PRAGMA query_only = OFF');
    }
  }

  inspectCsv = inspectCsv;

  importCsv(text: string, options: CsvImport): DbState & { inserted: number } {
    if (this.inTransaction()) throw new Error('A transaction is open. Run COMMIT or ROLLBACK first.');
    const rows = parseCsv(text, options.delimiter);
    if (options.hasHeader) rows.shift();
    const table = alwaysQuote(options.table);
    this.db.exec('BEGIN');
    try {
      if (options.replace) this.db.exec(`DROP TABLE IF EXISTS ${table}`);
      this.db.exec(`CREATE TABLE ${table} (${options.columns.map((c) => `${alwaysQuote(c.name)} ${c.type}`).join(', ')})`);
      const insert = this.db.prepare(`INSERT INTO ${table} VALUES (${options.columns.map(() => '?').join(', ')})`);
      try {
        for (const row of rows) insert.run(options.columns.map((c, i) => convert(row[i], c.type, options.delimiter)));
      } finally {
        insert.free();
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return { inserted: rows.length, ...this.state() };
  }

  exportFile(): Uint8Array {
    if (this.inTransaction()) throw new Error('A transaction is open. Run COMMIT or ROLLBACK first.');
    return this.db.export();
  }

  close(): void {
    this.db.close();
  }

  private execute(sql: string): StatementResult {
    const started = performance.now();
    const changesBefore = this.scalar('SELECT total_changes()');
    const statement = this.db.prepare(sql);
    const rows: Row[] = [];
    let truncated = false;
    let columns: string[];
    try {
      columns = statement.getColumnNames();
      // The typings miss the second argument, which keeps 64-bit integers exact.
      const read = statement.get.bind(statement) as (params: null, config: { useBigInt: boolean }) => SqlValue[];
      while (statement.step()) {
        if (rows.length === ROW_LIMIT) {
          truncated = true;
          break;
        }
        rows.push(read(null, { useBigInt: true }).map(tidy));
      }
    } finally {
      statement.free();
    }
    const ms = performance.now() - started;
    const wrote = this.scalar('SELECT total_changes()') !== changesBefore;
    const isDml = /^(INSERT|UPDATE|DELETE|REPLACE)$/i.test(tokenize(sql.slice(0, 200)).find((t) => t.kind === 'word')?.text ?? '');
    return {
      sql,
      kind: columns.length > 0 ? 'rows' : wrote || isDml ? 'change' : 'ok',
      columns,
      rows,
      truncated,
      changes: wrote ? this.db.getRowsModified() : 0,
      ms,
    };
  }

  private locate(cause: unknown, statement: StatementInput): SqlError {
    const error = explainError(messageOf(cause), statement.sql, this.schema(), (sql) => {
      try {
        this.db.prepare(sql).free();
        return null;
      } catch (failure) {
        return messageOf(failure);
      }
    });
    if (error.from !== undefined) error.from += statement.from;
    if (error.to !== undefined) error.to += statement.from;
    return error;
  }

  private scalar(sql: string): number {
    return Number(this.db.exec(sql)[0]?.values[0]?.[0] ?? 0);
  }

  private inTransaction(): boolean {
    try {
      this.db.exec('BEGIN');
    } catch {
      return true; // "cannot start a transaction within a transaction"
    }
    this.db.exec('ROLLBACK');
    return false;
  }

  private markClean(): void {
    this.changesAtSnapshot = this.scalar('SELECT total_changes()');
    this.schemaAtSnapshot = this.scalar('PRAGMA schema_version');
  }

  private state(): DbState {
    const inTransaction = this.inTransaction();
    const dirty =
      this.scalar('SELECT total_changes()') !== this.changesAtSnapshot || this.scalar('PRAGMA schema_version') !== this.schemaAtSnapshot;
    let snapshot: Uint8Array | null = null;
    if (dirty && !inTransaction) {
      snapshot = this.db.export();
      this.markClean();
    }
    return { schema: this.schema(), snapshot, inTransaction };
  }

  private schema(): Schema {
    const objects = this.db.exec(
      `SELECT name, type FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY type, rowid`,
    )[0]?.values ?? [];
    const tables = objects.map(([rawName, rawKind]): TableInfo => {
      const name = String(rawName);
      const kind = rawKind === 'view' ? 'view' : 'table';
      const quoted = alwaysQuote(name);
      try {
        const list = (pragma: string) => this.db.exec(`PRAGMA ${pragma}(${quoted})`)[0]?.values ?? [];
        const references = new Map(
          list('foreign_key_list').map((r) => [String(r[3]).toLowerCase(), { table: String(r[2]), column: String(r[4] ?? 'id') }]),
        );
        return {
          name,
          kind,
          columns: list('table_xinfo')
            .filter((r) => r[6] !== 1)
            .map((r) => {
              const ref = references.get(String(r[1]).toLowerCase());
              return { name: String(r[1]), type: String(r[2]), notNull: r[3] === 1, pk: Number(r[5]) > 0, ...(ref ? { ref } : {}) };
            }),
          rowCount: kind === 'view' ? null : this.scalar(`SELECT count(*) FROM ${quoted}`),
          indexes: list('index_list')
            .filter((r) => r[3] === 'c')
            .map((r) => ({
              name: String(r[1]),
              unique: r[2] === 1,
              columns: (this.db.exec(`PRAGMA index_info(${alwaysQuote(String(r[1]))})`)[0]?.values ?? []).map((c) => String(c[2] ?? 'expression')),
            })),
        };
      } catch {
        return { name, kind, columns: [], rowCount: null, indexes: [] }; // e.g. a view on a dropped table
      }
    });
    return { tables };
  }
}
