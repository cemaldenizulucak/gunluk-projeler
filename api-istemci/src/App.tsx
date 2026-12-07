import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { z } from 'zod';
import { RequestPanel } from './components/RequestPanel';
import { ResponsePanel, type ResponseState } from './components/ResponsePanel';
import { Sidebar } from './components/Sidebar';
import { usePersistentState } from './hooks/usePersistentState';
import { DEFAULT_VARIABLES, EXAMPLES } from './lib/examples';
import { addToHistory } from './lib/history';
import { RequestError, resolveRequest, sendRequest } from './lib/request';
import { requestSchema } from './lib/schema';
import { draftShape, emptyRow, historyEntrySchema, variableSchema, type RequestDraft } from './lib/types';

const themeSchema = z.enum(['light', 'dark']).nullable();
const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Rows that are fully empty are dropped from history so loading an entry stays tidy. */
const tidy = (d: RequestDraft): RequestDraft => {
  const headers = d.headers.filter((h) => h.key || h.value);
  return { ...d, url: d.url.trim(), headers: headers.length ? headers : [emptyRow()] };
};

export interface AppProps {
  fetchImpl?: typeof fetch;
}

export default function App({ fetchImpl }: AppProps) {
  const [vars, setVars] = usePersistentState('pingbox:variables', DEFAULT_VARIABLES, z.array(variableSchema));
  const [history, setHistory] = usePersistentState('pingbox:history', [], z.array(historyEntrySchema));
  const [draft, setDraft] = usePersistentState('pingbox:draft', EXAMPLES[0]!.draft, draftShape);
  const [theme, setTheme] = usePersistentState<'light' | 'dark' | null>('pingbox:theme', null, themeSchema);
  const [response, setResponse] = useState<ResponseState>({ kind: 'idle' });
  const [importOpen, setImportOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = (theme ?? (systemDark ? 'dark' : 'light')) === 'dark';
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const resolver = useMemo(() => zodResolver(requestSchema(vars)), [vars]);
  const form = useForm<RequestDraft>({ defaultValues: draft, resolver, mode: 'onSubmit', reValidateMode: 'onChange' });

  // Keep the unsent request between visits.
  useEffect(() => {
    const sub = form.watch((values) => {
      const parsed = draftShape.safeParse(values);
      if (parsed.success) setDraft(parsed.data);
    });
    return () => sub.unsubscribe();
  }, [form, setDraft]);

  const load = (d: RequestDraft) => {
    form.reset(structuredClone(d));
    setImportOpen(false);
  };

  const send = async (d: RequestDraft) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const request = resolveRequest(d, vars);
    setResponse({ kind: 'loading', startedAt: performance.now(), request });
    const base = { id: newId(), at: Date.now(), request: tidy(d) };
    try {
      const result = await sendRequest(request, { signal: controller.signal, ...(fetchImpl ? { fetchImpl } : {}) });
      if (abortRef.current !== controller) return;
      setResponse({ kind: 'done', result, request });
      setHistory((h) => addToHistory(h, { ...base, status: result.status, timeMs: result.timeMs }));
    } catch (e) {
      if (abortRef.current !== controller) return;
      const err = e instanceof RequestError ? e : new RequestError('network', String(e));
      setResponse({ kind: 'error', errorKind: err.kind, message: err.message, request });
      if (err.kind !== 'aborted')
        setHistory((h) =>
          addToHistory(h, { ...base, status: null, timeMs: null, error: err.kind === 'timeout' ? 'timeout' : 'network error' }),
        );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancel = () => abortRef.current?.abort();

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-4 p-3 sm:p-5">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-teal-600 font-bold text-white">
            ⇄
          </span>
          <div>
            <h1 className="text-lg leading-tight font-semibold">Pingbox</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">A small API client that runs in your browser</p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" className="btn btn-ghost" onClick={() => setImportOpen((o) => !o)} aria-expanded={importOpen}>
            Import cURL
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setTheme(dark ? 'light' : 'dark')}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {dark ? '☀︎' : '☾'}
          </button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="order-2 lg:order-1">
          <Sidebar
            history={history}
            onLoad={load}
            onDelete={(id) => setHistory((h) => h.filter((e) => e.id !== id))}
            onClear={() => setHistory([])}
          />
        </div>
        <main className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
          <FormProvider {...form}>
            <RequestPanel
              vars={vars}
              onVarsChange={setVars}
              sending={response.kind === 'loading'}
              onSend={send}
              onCancel={cancel}
              importOpen={importOpen}
              onImportOpenChange={setImportOpen}
              onImport={load}
            />
          </FormProvider>
          <ResponsePanel state={response} onCancel={cancel} />
        </main>
      </div>

      <footer className="text-center text-xs text-slate-500">
        Requests go straight from your browser to the API. Nothing is sent anywhere else; history and variables stay in this browser.
      </footer>
    </div>
  );
}
