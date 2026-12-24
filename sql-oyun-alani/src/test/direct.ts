import initSqlJs from 'sql.js';
import { SqlEngine } from '../engine/engine';
import type { DbClient } from '../engine/types';

const sql = await initSqlJs({ useOldExtensionFunctions: false });

export const createEngine = () => new SqlEngine(sql);

/** The real SQLite engine without the worker around it. */
export function directClient(): DbClient & { engine: SqlEngine } {
  const engine = createEngine();
  return {
    engine,
    open: async (source) => engine.open(source),
    run: async (statements) => engine.run(statements),
    explain: async (statement) => engine.explain(statement),
    check: async (statement, solution, ordered) => engine.check(statement, solution, ordered),
    inspectCsv: async (text, options) => engine.inspectCsv(text, options),
    importCsv: async (text, options) => engine.importCsv(text, options),
    exportFile: async () => engine.exportFile(),
    cancel: () => undefined,
  };
}
