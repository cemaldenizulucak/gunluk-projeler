export type SqlValue = number | bigint | string | null | Uint8Array;
export type Row = SqlValue[];

export interface StatementResult {
  sql: string;
  /** rows: it returned columns · change: it wrote rows · ok: anything else (DDL, PRAGMA, BEGIN…) */
  kind: 'rows' | 'change' | 'ok';
  columns: string[];
  rows: Row[];
  /** True when reading stopped at the row cap. */
  truncated: boolean;
  changes: number;
  ms: number;
}

export interface SqlError {
  message: string;
  /** Position in the text the user ran, when it can be worked out. */
  from?: number;
  to?: number;
  suggestion?: string;
}

/** One statement and where it starts in the editor. */
export interface StatementInput {
  sql: string;
  from: number;
}

/** What the database looks like after a call that may have changed it. */
export interface DbState {
  schema: Schema;
  /** A full copy of the file, or null when nothing changed or a transaction is still open. */
  snapshot: Uint8Array | null;
  inTransaction: boolean;
}

export interface RunOutcome extends DbState {
  results: StatementResult[];
  error: SqlError | null;
  ms: number;
}

export interface Column {
  name: string;
  type: string;
  pk: boolean;
  notNull: boolean;
  ref?: { table: string; column: string };
}

export interface TableInfo {
  name: string;
  kind: 'table' | 'view';
  columns: Column[];
  rowCount: number | null;
  indexes: { name: string; columns: string[]; unique: boolean }[];
}

export interface Schema {
  tables: TableInfo[];
}

export interface PlanRow {
  id: number;
  parent: number;
  detail: string;
}

export type SampleId = 'coffee' | 'bikes';
export type DbSource = { sample: SampleId } | { bytes: Uint8Array | null };

export type ColumnType = 'INTEGER' | 'REAL' | 'TEXT';

export interface CsvInspection {
  delimiter: string;
  hasHeader: boolean;
  columns: { name: string; type: ColumnType }[];
  preview: string[][];
  rowCount: number;
  /** Rows whose number of fields differs from the first row. */
  ragged: number;
}

export interface CsvImport {
  table: string;
  delimiter: string;
  hasHeader: boolean;
  columns: { name: string; type: ColumnType }[];
  replace: boolean;
}

export interface CheckOutcome {
  result: StatementResult | null;
  error: SqlError | null;
  verdict: { pass: boolean; message: string } | null;
}

/** Everything the UI can ask of a database. Implemented by the worker client and, in tests, in-process. */
export interface DbClient {
  open(source: DbSource): Promise<DbState>;
  run(statements: StatementInput[]): Promise<RunOutcome>;
  explain(statement: StatementInput): Promise<{ plan: PlanRow[]; error: SqlError | null }>;
  check(statement: StatementInput, solution: string, ordered: boolean): Promise<CheckOutcome>;
  inspectCsv(text: string, options?: { delimiter?: string; hasHeader?: boolean }): Promise<CsvInspection>;
  importCsv(text: string, options: CsvImport): Promise<DbState & { inserted: number }>;
  exportFile(): Promise<Uint8Array>;
  /** Stops whatever is running. Pending calls reject with CancelledError and the database must be opened again. */
  cancel(): void;
}

export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}
