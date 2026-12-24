import { useEffect, useRef, useState } from 'react';
import type { ColumnType, CsvImport, CsvInspection, DbClient } from '../engine/types';
import { columnNames } from '../engine/csv';
import { plural } from '../lib/format';
import { useApp } from '../state/context';

const DELIMITERS = [
  [',', 'Comma'],
  [';', 'Semicolon'],
  ['\t', 'Tab'],
  ['|', 'Pipe'],
] as const;

export interface CsvFile {
  name: string;
  text: string;
}

export function ImportDialog({ file, client, onClose }: { file: CsvFile; client: DbClient; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const importCsv = useApp((s) => s.importCsv);
  const tables = useApp((s) => s.schema.tables);
  const [form, setForm] = useState<CsvInspection | null>(null);
  const [table, setTable] = useState(() => columnNames([file.name.replace(/\.[^.]*$/, '')])[0]!);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let current = true;
    client.inspectCsv(file.text).then(
      (result) => current && setForm(result),
      (cause: Error) => current && setError(cause.message),
    );
    return () => {
      current = false;
    };
  }, [client, file]);

  const inspectAgain = async (options: { delimiter: string; hasHeader?: boolean }) => {
    try {
      setForm(await client.inspectCsv(file.text, options));
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  };

  const existing = tables.find((t) => t.name.toLowerCase() === table.trim().toLowerCase());
  const names = form?.columns.map((c) => c.name.trim().toLowerCase()) ?? [];
  const problem = !table.trim()
    ? 'Give the table a name.'
    : /^sqlite_/i.test(table.trim())
      ? 'Names that start with sqlite_ are reserved.'
      : existing?.kind === 'view'
        ? `A view named ${existing.name} exists. Choose another name.`
        : names.some((name) => !name)
          ? 'Every column needs a name.'
          : new Set(names).size < names.length
            ? 'Two columns have the same name.'
            : '';

  const setColumn = (index: number, patch: Partial<{ name: string; type: ColumnType }>) =>
    setForm((f) => f && { ...f, columns: f.columns.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

  const submit = async () => {
    if (!form || problem) return;
    setBusy(true);
    setError('');
    const options: CsvImport = {
      table: table.trim(),
      delimiter: form.delimiter,
      hasHeader: form.hasHeader,
      columns: form.columns.map((c) => ({ ...c, name: c.name.trim() })),
      replace: replace && existing !== undefined,
    };
    try {
      await importCsv(file.text, options);
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="import-title" className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-5 text-ink shadow-2xl backdrop:bg-black/50">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2 id="import-title" className="text-lg font-semibold">Import {file.name}</h2>
        {!form && !error && <p className="mt-3 text-sm text-muted">Reading the file…</p>}
        {form && (
          <>
            <p className="mt-1 text-sm text-muted">
              {plural(form.rowCount, 'row')}. Column types were worked out from the values; empty cells become NULL.
              {form.ragged > 0 && ` ${plural(form.ragged, 'row')} with a different number of cells: missing cells become NULL and extra cells are left out.`}
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <label className="text-sm font-medium">
                Table name
                <input className="field mt-1 block w-52 font-mono" value={table} onChange={(e) => setTable(e.target.value)} />
              </label>
              <label className="text-sm font-medium">
                Separator
                <select className="field mt-1 block" value={form.delimiter} onChange={(e) => void inspectAgain({ delimiter: e.target.value })}>
                  {DELIMITERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="flex h-8 items-center gap-2 text-sm">
                <input type="checkbox" className="accent-accent" checked={form.hasHeader} onChange={(e) => void inspectAgain({ delimiter: form.delimiter, hasHeader: e.target.checked })} />
                First row has column names
              </label>
              {existing?.kind === 'table' && (
                <label className="flex h-8 items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-accent" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                  Replace the existing table {existing.name}
                </label>
              )}
            </div>
            <div className="mt-4 max-h-[45vh] overflow-auto rounded-md border border-line">
              <table className="text-left text-xs">
                <thead className="bg-sunken">
                  <tr>
                    {form.columns.map((column, i) => (
                      <th key={i} className="p-2 align-top font-normal">
                        <input aria-label={`Name of column ${i + 1}`} className="field w-36 font-mono" value={column.name} onChange={(e) => setColumn(i, { name: e.target.value })} />
                        <select aria-label={`Type of column ${i + 1}`} className="field mt-1 block w-36" value={column.type} onChange={(e) => setColumn(i, { type: e.target.value as ColumnType })}>
                          <option value="INTEGER">Whole number</option>
                          <option value="REAL">Decimal</option>
                          <option value="TEXT">Text</option>
                        </select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {form.preview.map((row, r) => (
                    <tr key={r} className="border-t border-line">
                      {form.columns.map((_, c) => (
                        <td key={c} className="max-w-48 truncate px-3 py-1.5 font-mono">{row[c] || <span className="text-muted italic">NULL</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {(error || problem) && <p role="alert" className="mt-3 text-sm text-bad">{error || problem}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!form || busy || problem !== '' || (existing?.kind === 'table' && !replace)}>
            {busy ? 'Importing…' : 'Import'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
