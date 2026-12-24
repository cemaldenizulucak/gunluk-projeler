import { createStore } from 'zustand/vanilla';
import { CHALLENGES, type Challenge } from '../data/challenges';
import { DB_IDS, type DbId } from '../data/databases';
import { STARTERS } from '../data/starters';
import { splitStatements, statementAt } from '../engine/tokenizer';
import {
  CancelledError,
  type CsvImport,
  type DbClient,
  type DbState,
  type PlanRow,
  type Schema,
  type SqlError,
  type StatementInput,
  type StatementResult,
} from '../engine/types';
import { formatCount, plural } from '../lib/format';
import { decodeShare } from '../lib/share';
import { readSetting, writeSetting, type FileStore } from '../lib/storage';

export interface HistoryEntry {
  id: number;
  at: number;
  db: DbId;
  sql: string;
  status: 'ok' | 'error' | 'stopped' | 'draft';
  /** "14 rows", or the error message. */
  detail: string;
  ms: number;
}

export type Output =
  | { kind: 'run'; runId: number; results: StatementResult[]; error: SqlError | null; ms: number }
  | { kind: 'plan'; sql: string; plan: PlanRow[]; error: SqlError | null }
  | { kind: 'check'; runId: number; challenge: Challenge; result: StatementResult | null; error: SqlError | null; verdict: { pass: boolean; message: string } | null };

export interface Notice {
  tone: 'info' | 'error';
  text: string;
}

export interface AppState {
  db: DbId;
  /** loading: opening a database · running: a query is executing */
  status: 'loading' | 'idle' | 'running' | 'failed';
  runningSince: number;
  schema: Schema;
  inTransaction: boolean;
  /** The open database differs from the original sample. */
  modified: boolean;
  drafts: Record<DbId, string>;
  output: Output | null;
  notice: Notice | null;
  history: HistoryEntry[];
  solved: string[];
  challenge: Challenge | null;
  /** A file waiting for permission to replace what is in My database. */
  pendingFile: { name: string; bytes: Uint8Array } | null;

  start(hash: string): Promise<void>;
  switchDb(db: DbId): Promise<void>;
  resetDb(): Promise<void>;
  openFile(bytes: Uint8Array, name: string, replace?: boolean): Promise<void>;
  answerPendingFile(replace: boolean): Promise<void>;
  importCsv(text: string, options: CsvImport): Promise<void>;
  exportFile(): Promise<Uint8Array | null>;
  setDraft(sql: string): void;
  run(target: { selection?: { from: number; to: number }; cursor?: number }): Promise<void>;
  explain(cursor: number): Promise<void>;
  check(cursor: number): Promise<void>;
  stop(): void;
  chooseChallenge(challenge: Challenge | null): Promise<void>;
  clearHistory(): void;
  notify(notice: Notice | null): void;
}

const HISTORY_LIMIT = 100;
const EMPTY: Schema = { tables: [] };
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const parseDrafts = (value: unknown): Record<DbId, string> | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const saved = value as Record<string, unknown>;
  return Object.fromEntries(DB_IDS.map((id) => [id, typeof saved[id] === 'string' ? saved[id] : STARTERS[id]])) as Record<DbId, string>;
};

const parseHistory = (value: unknown): HistoryEntry[] | undefined =>
  Array.isArray(value)
    ? value.filter(
        (e): e is HistoryEntry =>
          typeof e?.id === 'number' && typeof e.at === 'number' && typeof e.sql === 'string' && typeof e.detail === 'string' &&
          typeof e.ms === 'number' && DB_IDS.includes(e.db) && ['ok', 'error', 'stopped', 'draft'].includes(e.status),
      )
    : undefined;

function summarize(results: StatementResult[]): string {
  const last = results.at(-1);
  if (!last) return 'Nothing to run';
  const text = last.kind === 'rows' ? `${plural(last.rows.length, 'row')}${last.truncated ? ' (limit)' : ''}` : last.kind === 'change' ? `${plural(last.changes, 'row')} changed` : 'Done';
  return results.length > 1 ? `${formatCount(results.length)} statements, last: ${text}` : text;
}

export function createAppStore(client: DbClient, files: FileStore) {
  /** The last committed state of the open database, or null while a sample is untouched. */
  let snapshot: Uint8Array | null = null;
  let nextRun = 1;

  return createStore<AppState>()((set, get) => {
    const source = (db: DbId, bytes: Uint8Array | null) => (bytes || db === 'own' ? { bytes } : { sample: db });

    /** Takes over the state of the database after a call, and stores a changed file. */
    const adopt = (state: DbState) => {
      set({ schema: state.schema, inTransaction: state.inTransaction });
      if (!state.snapshot) return;
      snapshot = state.snapshot;
      set({ modified: true });
      files.save(get().db, state.snapshot).catch(() =>
        set({ notice: { tone: 'error', text: 'This browser did not save the database. Export it before closing the tab.' } }),
      );
    };

    const open = async (db: DbId, bytes: Uint8Array | null) => {
      const state = await client.open(source(db, bytes));
      snapshot = bytes;
      set({ db, schema: state.schema, inTransaction: false, modified: bytes !== null, status: 'idle' });
    };

    /** Opens the saved copy of a database, or the original if there is none or it is unreadable. */
    const load = async (db: DbId) => {
      set({ db, status: 'loading', output: null, schema: EMPTY });
      writeSetting('db', db);
      const saved = await files.load(db).catch(() => null);
      try {
        await open(db, saved);
      } catch (error) {
        try {
          if (!saved) throw error;
          await open(db, null);
          set({ notice: { tone: 'error', text: 'The saved copy could not be opened, so this is the original database.' } });
        } catch (cause) {
          set({ status: 'failed', notice: { tone: 'error', text: `The database engine did not start: ${messageOf(cause)}` } });
        }
      }
    };

    const remember = (entry: Omit<HistoryEntry, 'id' | 'at' | 'db'>) => {
      const { history, db } = get();
      const rest = history[0]?.sql === entry.sql && history[0].db === db ? history.slice(1) : history;
      const id = Math.max(0, ...history.map((h) => h.id)) + 1;
      const next = [{ id, at: Date.now(), db, ...entry }, ...rest].slice(0, HISTORY_LIMIT);
      set({ history: next });
      writeSetting('history', next);
    };

    /** Marks the app busy while `work` runs. After a stop, brings back the last committed state. */
    const busy = async (sql: string, work: () => Promise<void>) => {
      if (get().status !== 'idle') return;
      const lostTransaction = get().inTransaction;
      const started = Date.now();
      set({ status: 'running', runningSince: started, notice: null });
      try {
        await work();
        set({ status: 'idle' });
      } catch (error) {
        const stopped = error instanceof CancelledError;
        const detail = stopped ? 'Stopped' : messageOf(error);
        remember({ sql, status: stopped ? 'stopped' : 'error', detail, ms: Date.now() - started });
        set({
          output: null,
          notice: stopped
            ? { tone: 'info', text: `Stopped. The database is as it was before this run${lostTransaction ? ', without the open transaction' : ''}.` }
            : { tone: 'error', text: `The query could not finish: ${detail}` },
        });
        try {
          await open(get().db, snapshot);
        } catch (cause) {
          set({ status: 'failed', notice: { tone: 'error', text: `The database could not be opened again: ${messageOf(cause)}` } });
        }
      }
    };

    const current = (cursor: number) => statementAt(splitStatements(get().drafts[get().db]), cursor);

    return {
      db: readSetting('db', (v) => DB_IDS.find((id) => id === v), 'coffee'),
      status: 'loading',
      runningSince: 0,
      schema: EMPTY,
      inTransaction: false,
      modified: false,
      drafts: readSetting('drafts', parseDrafts, { ...STARTERS }),
      output: null,
      notice: null,
      history: readSetting('history', parseHistory, []),
      solved: readSetting('solved', (v) => (Array.isArray(v) ? v.filter((id) => CHALLENGES.some((c) => c.id === id)) : undefined), []),
      challenge: null,
      pendingFile: null,

      async start(hash) {
        const shared = decodeShare(hash);
        await load(shared?.db ?? get().db);
        if (!shared) return;
        const draft = get().drafts[shared.db];
        if (draft.trim() && draft !== STARTERS[shared.db] && draft !== shared.sql) {
          remember({ sql: draft, status: 'draft', detail: 'Your text before opening a link', ms: 0 });
        }
        get().setDraft(shared.sql);
        // A link must never run by itself: the query may change data.
        set({ notice: { tone: 'info', text: 'This query came from a link. Read it, then press Run.' } });
      },

      async switchDb(db) {
        const { status, challenge } = get();
        if (db === get().db || status === 'loading' || status === 'running') return;
        set({ notice: null, challenge: challenge?.db === db ? challenge : null });
        await load(db);
      },

      async resetDb() {
        const { db, status } = get();
        if (status === 'loading' || status === 'running') return;
        await files.remove(db).catch(() => undefined);
        await load(db);
        if (get().status === 'idle') set({ notice: { tone: 'info', text: db === 'own' ? 'My database is empty again.' : 'The sample data is back to the original.' } });
      },

      async openFile(bytes, name, replace = false) {
        if (get().status !== 'idle') return;
        if (!replace && (await files.load('own').catch(() => null))) {
          set({ pendingFile: { name, bytes } });
          return;
        }
        const previous = get().db;
        set({ status: 'loading', notice: null });
        try {
          await open('own', bytes);
        } catch (error) {
          // The engine keeps the previous database when a file cannot be opened.
          set({ db: previous, status: 'idle', notice: { tone: 'error', text: `${name} could not be opened: ${messageOf(error)}` } });
          return;
        }
        writeSetting('db', 'own');
        set({ output: null, challenge: null, notice: { tone: 'info', text: `Opened ${name}. Changes stay in this browser; the file on your disk is not touched.` } });
        const table = get().schema.tables[0];
        if (table) get().setDraft(`SELECT * FROM "${table.name.replaceAll('"', '""')}" LIMIT 100;\n`);
        await files.save('own', bytes).catch(() => undefined);
      },

      async answerPendingFile(replace) {
        const file = get().pendingFile;
        set({ pendingFile: null });
        if (file && replace) await get().openFile(file.bytes, file.name, true);
      },

      async importCsv(text, options) {
        const state = await client.importCsv(text, options);
        adopt(state);
        set({ notice: { tone: 'info', text: `Imported ${plural(state.inserted, 'row')} into ${options.table}.` } });
      },

      async exportFile() {
        try {
          return await client.exportFile();
        } catch (error) {
          set({ notice: { tone: 'error', text: messageOf(error) } });
          return null;
        }
      },

      setDraft(sql) {
        const drafts = { ...get().drafts, [get().db]: sql };
        set({ drafts });
        writeSetting('drafts', drafts);
      },

      async run({ selection, cursor }) {
        const text = get().drafts[get().db];
        let statements: StatementInput[];
        if (selection) {
          statements = splitStatements(text.slice(selection.from, selection.to)).map((s) => ({ sql: s.sql, from: s.from + selection.from }));
        } else if (cursor !== undefined) {
          const statement = current(cursor);
          statements = statement ? [statement] : [];
        } else {
          statements = splitStatements(text);
        }
        if (statements.length === 0) {
          set({ notice: { tone: 'info', text: 'There is no statement to run. Write one first.' } });
          return;
        }
        const inputs = statements.map(({ sql, from }) => ({ sql, from }));
        const sql = inputs.map((s) => s.sql).join(';\n');
        await busy(sql, async () => {
          const outcome = await client.run(inputs);
          adopt(outcome);
          set({ output: { kind: 'run', runId: nextRun++, results: outcome.results, error: outcome.error, ms: outcome.ms } });
          remember({
            sql,
            status: outcome.error ? 'error' : 'ok',
            detail: outcome.error?.message ?? summarize(outcome.results),
            ms: outcome.ms,
          });
        });
      },

      async explain(cursor) {
        const statement = current(cursor);
        if (!statement) {
          set({ notice: { tone: 'info', text: 'There is no statement to explain. Write one first.' } });
          return;
        }
        await busy(statement.sql, async () => {
          const { plan, error } = await client.explain({ sql: statement.sql, from: statement.from });
          set({ output: { kind: 'plan', sql: statement.sql, plan, error } });
        });
      },

      async check(cursor) {
        const { challenge } = get();
        const statement = current(cursor);
        if (!challenge) return;
        if (!statement) {
          set({ notice: { tone: 'info', text: 'Write your answer in the editor first.' } });
          return;
        }
        await busy(statement.sql, async () => {
          const outcome = await client.check({ sql: statement.sql, from: statement.from }, challenge.solution, challenge.ordered);
          set({ output: { kind: 'check', runId: nextRun++, challenge, ...outcome } });
          if (outcome.verdict?.pass && !get().solved.includes(challenge.id)) {
            const solved = [...get().solved, challenge.id];
            set({ solved });
            writeSetting('solved', solved);
          }
        });
      },

      stop() {
        if (get().status === 'running') client.cancel();
      },

      async chooseChallenge(challenge) {
        if (challenge && challenge.db !== get().db) await get().switchDb(challenge.db);
        if (challenge && challenge.db !== get().db) return; // busy with something else
        set({ challenge, output: null });
      },

      clearHistory() {
        set({ history: [] });
        writeSetting('history', []);
      },

      notify: (notice) => set({ notice }),
    };
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
