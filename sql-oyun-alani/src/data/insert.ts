import type { Database, SqlValue } from 'sql.js';

/** Bulk insert through one prepared statement. The caller opens the transaction. */
export function insertRows(db: Database, table: string, rows: SqlValue[][]): void {
  const statement = db.prepare(`INSERT INTO ${table} VALUES (${rows[0]!.map(() => '?').join(', ')})`);
  for (const row of rows) statement.run(row);
  statement.free();
}
