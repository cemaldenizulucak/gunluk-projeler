import { useEffect, useState } from 'react';
import { formatBytes, formatDuration, prettyBody } from '../lib/format';
import type { ErrorKind, ResolvedRequest, ResponseResult } from '../lib/types';
import { CopyButton } from './CopyButton';
import { JsonView } from './JsonView';
import { StatusBadge } from './StatusBadge';
import { TabPanel, Tabs } from './Tabs';

export type ResponseState =
  | { kind: 'idle' }
  | { kind: 'loading'; startedAt: number; request: ResolvedRequest }
  | { kind: 'done'; result: ResponseResult; request: ResolvedRequest }
  | { kind: 'error'; errorKind: ErrorKind; message: string; request: ResolvedRequest };

export function ResponsePanel({ state, onCancel }: { state: ResponseState; onCancel: () => void }) {
  return (
    <section className="card flex min-h-80 flex-col overflow-hidden" aria-label="Response" aria-busy={state.kind === 'loading'}>
      <h2 className="sr-only">Response</h2>
      {state.kind === 'idle' && <Idle />}
      {state.kind === 'loading' && <Loading startedAt={state.startedAt} onCancel={onCancel} />}
      {state.kind === 'error' && <ErrorView state={state} />}
      {state.kind === 'done' && <Result result={state.result} />}
    </section>
  );
}

function Idle() {
  return (
    <div className="m-auto max-w-sm p-6 text-center text-sm text-slate-500 dark:text-slate-400">
      <p className="text-base font-medium text-slate-700 dark:text-slate-200">No response yet</p>
      <p className="mt-1">
        Enter a URL and press <kbd className="rounded border border-slate-300 px-1 text-xs dark:border-slate-700">Ctrl</kbd> +{' '}
        <kbd className="rounded border border-slate-300 px-1 text-xs dark:border-slate-700">Enter</kbd>, or pick an example from the
        sidebar.
      </p>
    </div>
  );
}

function Loading({ startedAt, onCancel }: { startedAt: number; onCancel: () => void }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="m-auto flex flex-col items-center gap-3 p-6 text-sm text-slate-500 dark:text-slate-400" role="status">
      <span className="spinner size-6 rounded-full border-2 border-teal-500 border-t-transparent" aria-hidden />
      <span className="tabular">Waiting for response… {formatDuration(Math.max(0, now - startedAt))}</span>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        Cancel request
      </button>
    </div>
  );
}

const ERROR_TITLE: Record<ErrorKind, string> = {
  network: 'Could not reach the server',
  timeout: 'The request timed out',
  aborted: 'Request cancelled',
};

function ErrorView({ state }: { state: Extract<ResponseState, { kind: 'error' }> }) {
  return (
    <div role="alert" className="m-auto max-w-lg space-y-2 p-6 text-sm">
      <p className="text-base font-semibold text-rose-700 dark:text-rose-400">{ERROR_TITLE[state.errorKind]}</p>
      <p className="text-slate-600 dark:text-slate-300">{state.message}</p>
      {state.errorKind === 'network' && (
        <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-400">
          <li>
            The API may not allow requests from other websites (<abbr title="Cross-Origin Resource Sharing">CORS</abbr>). Browsers block
            those responses; try the cURL command from the Code tab in a terminal.
          </li>
          <li>Check the address, and that the site uses https (an https page cannot call http URLs).</li>
          <li>Check your internet connection.</li>
        </ul>
      )}
      <p className="break-all font-mono text-xs text-slate-500">
        {state.request.method} {state.request.url}
      </p>
    </div>
  );
}

type RTab = 'body' | 'headers';

function Result({ result }: { result: ResponseResult }) {
  const [tab, setTab] = useState<RTab>('body');
  const [raw, setRaw] = useState(false);
  const pretty = prettyBody(result.body, result.contentType);
  const shown = raw ? result.body : pretty.text;

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
        aria-live="polite"
      >
        <StatusBadge status={result.status} statusText={result.statusText} />
        <span className="tabular text-slate-600 dark:text-slate-300">
          <span className="text-slate-400">Time</span> {formatDuration(result.timeMs)}
        </span>
        <span className="tabular text-slate-600 dark:text-slate-300">
          <span className="text-slate-400">Size</span> {formatBytes(result.sizeBytes)}
        </span>
        {result.contentType && <span className="truncate font-mono text-xs text-slate-400">{result.contentType}</span>}
      </div>
      <Tabs<RTab>
        label="Response parts"
        idPrefix="res"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'body', label: 'Body' },
          { id: 'headers', label: 'Headers', badge: <span className="tabular text-xs text-slate-400">{result.headers.length}</span> },
        ]}
      />
      <TabPanel idPrefix="res" id="body" active={tab === 'body'}>
        {result.body ? (
          <div className="space-y-2">
            <div className="flex items-center justify-end gap-1">
              {pretty.isJson && (
                <label className="mr-auto flex items-center gap-1.5 text-xs text-slate-500">
                  <input type="checkbox" className="accent-teal-600" checked={raw} onChange={(e) => setRaw(e.target.checked)} />
                  Raw
                </label>
              )}
              <CopyButton text={shown} label="Copy body" />
            </div>
            <pre
              className="max-h-[60vh] overflow-auto rounded-md bg-slate-50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words dark:bg-slate-950"
              aria-label="Response body"
              tabIndex={0}
            >
              {pretty.isJson && !raw ? <JsonView text={shown} /> : shown}
            </pre>
          </div>
        ) : (
          <p className="text-sm text-slate-500">The response has no body.</p>
        )}
      </TabPanel>
      <TabPanel idPrefix="res" id="headers" active={tab === 'headers'}>
        <table className="w-full text-left font-mono text-xs">
          <tbody>
            {result.headers.map(([k, v]) => (
              <tr key={k} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <th scope="row" className="py-1.5 pr-4 align-top font-semibold whitespace-nowrap text-slate-600 dark:text-slate-300">
                  {k}
                </th>
                <td className="py-1.5 break-all">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">
          Browsers only show the headers a server chooses to expose (Access-Control-Expose-Headers).
        </p>
      </TabPanel>
    </>
  );
}
