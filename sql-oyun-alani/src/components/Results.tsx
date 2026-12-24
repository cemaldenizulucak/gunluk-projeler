import { useState } from 'react';
import type { SqlError, StatementResult } from '../engine/types';
import { ROW_LIMIT } from '../engine/limits';
import { download, formatCount, formatMs, plural, toCsv, toJson, toTsv } from '../lib/format';
import { useApp } from '../state/context';
import type { Output } from '../state/store';
import { Icon } from './Icon';
import { Menu } from './Menu';
import { PlanView } from './PlanView';
import { ResultGrid } from './ResultGrid';

function ErrorCard({ error, onShow }: { error: SqlError; onShow(from: number, to: number): void }) {
  const { from, to } = error;
  return (
    <div role="alert" className="m-4 rounded-lg bg-bad-soft p-4">
      <p className="font-mono text-sm font-semibold text-bad">{error.message}</p>
      {error.suggestion && <p className="mt-1 text-sm">{error.suggestion}</p>}
      {from !== undefined && to !== undefined && (
        <button type="button" className="btn mt-3" onClick={() => onShow(from, to)}>Show in editor</button>
      )}
    </div>
  );
}

const tabLabel = (result: StatementResult) => result.sql.replace(/\s+/g, ' ').slice(0, 28);

function ResultBody({ result }: { result: StatementResult }) {
  if (result.kind === 'change') return <p className="p-4 text-sm">{plural(result.changes, 'row')} changed.</p>;
  if (result.kind === 'ok') return <p className="p-4 text-sm">Done. This statement returns no rows.</p>;
  if (result.rows.length === 0) {
    return <p className="p-4 text-sm">The query ran and found no rows. Its columns are {result.columns.join(', ')}.</p>;
  }
  return <ResultGrid columns={result.columns} rows={result.rows} />;
}

function ResultActions({ result }: { result: StatementResult }) {
  const notify = useApp((s) => s.notify);
  const { columns, rows } = result;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toTsv(columns, rows));
      notify({ tone: 'info', text: `Copied ${plural(rows.length, 'row')}. Paste into a spreadsheet.` });
    } catch {
      notify({ tone: 'error', text: 'The browser did not allow copying. Download the CSV instead.' });
    }
  };
  return (
    <Menu
      label="Export result"
      items={[
        { label: 'Download CSV', onSelect: () => download('result.csv', toCsv(columns, rows), 'text/csv') },
        { label: 'Download JSON', onSelect: () => download('result.json', toJson(columns, rows), 'application/json') },
        { label: 'Copy for spreadsheets', onSelect: () => void copy() },
      ]}
    >
      Export
    </Menu>
  );
}

function RunOutput({ output, onShow }: { output: Extract<Output, { kind: 'run' }>; onShow(from: number, to: number): void }) {
  const { results, error, ms } = output;
  // Start on the error, or on the last statement that returned rows.
  const lastRows = results.findLastIndex((result) => result.kind === 'rows');
  const [tab, setTab] = useState(error ? results.length : lastRows >= 0 ? lastRows : results.length - 1);
  const result = results[tab];
  return (
    <>
      <div className="flex min-h-11 items-center gap-2 border-b border-line px-3">
        {results.length + (error ? 1 : 0) > 1 && (
          <div role="tablist" aria-label="Statements" className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1.5">
            {[...results.map(tabLabel), ...(error ? ['Error'] : [])].map((label, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === tab}
                onClick={() => setTab(i)}
                className={`shrink-0 rounded-md px-2 py-1 font-mono text-xs ${i === tab ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-sunken'}`}
              >
                {i + 1}. {label}
              </button>
            ))}
          </div>
        )}
        <p role="status" className="mr-auto shrink-0 text-sm text-muted tabular">
          {result?.kind === 'rows' && `${plural(result.rows.length, 'row')} · `}
          {formatMs(result?.ms ?? ms)}
        </p>
        {result?.kind === 'rows' && result.rows.length > 0 && <ResultActions result={result} />}
      </div>
      {result?.truncated && (
        <p className="bg-warn-soft px-4 py-1.5 text-sm text-warn">Showing the first {formatCount(ROW_LIMIT)} rows. Add a LIMIT or a WHERE to see others.</p>
      )}
      {result ? <ResultBody key={tab} result={result} /> : error && <ErrorCard error={error} onShow={onShow} />}
    </>
  );
}

function CheckOutput({ output, onShow }: { output: Extract<Output, { kind: 'check' }>; onShow(from: number, to: number): void }) {
  const { verdict, result, error } = output;
  return (
    <>
      {verdict && (
        <p role="status" className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium ${verdict.pass ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}>
          <Icon name={verdict.pass ? 'check' : 'close'} />
          {verdict.message}
        </p>
      )}
      {error && <ErrorCard error={error} onShow={onShow} />}
      {result && <ResultBody result={result} />}
    </>
  );
}

export function Results({ output, onShow }: { output: Output | null; onShow(from: number, to: number): void }) {
  if (!output) {
    return (
      <div className="grid flex-1 place-items-center p-6 text-center text-sm text-muted">
        <p>
          Results appear here. Press <kbd>Ctrl</kbd> <kbd>Enter</kbd> to run the marked statement.
        </p>
      </div>
    );
  }
  if (output.kind === 'run') return <RunOutput key={output.runId} output={output} onShow={onShow} />;
  if (output.kind === 'check') return <CheckOutput key={output.runId} output={output} onShow={onShow} />;
  return output.error ? <ErrorCard error={output.error} onShow={onShow} /> : <PlanView sql={output.sql} plan={output.plan} />;
}
