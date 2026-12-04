import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Editor, type ViewMode } from './components/Editor';
import { DownloadIcon, InstallIcon, MoonIcon, OfflineIcon, PlusIcon, SunIcon, UploadIcon } from './components/Icons';
import { Sidebar } from './components/Sidebar';
import { Toast } from './components/Toast';
import { useInstallPrompt, useOnline } from './hooks/useEnvironment';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { addNote, db, putNotes, removeNote, saveBody, seedIfFirstRun, setPinned, type NotesDB } from './lib/db';
import { createNote, deriveTitle, fileNameFor, parseBackup, toBackup, type Note } from './lib/notes';

const SELECTED_KEY = 'margin-notes:selected';
const VIEW_KEY = 'margin-notes:view';

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export default function App({ database = db }: { database?: NotesDB }) {
  const [error, setError] = useState<string | null>(null);
  const notes = useLiveQuery(
    () =>
      database.notes.toArray().catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        return [] as Note[];
      }),
    [database],
  );
  const [selectedId, setSelectedId] = useState<string | null>(() => localStorage.getItem(SELECTED_KEY));
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>(() => {
    const v = localStorage.getItem(VIEW_KEY);
    return v === 'write' || v === 'preview' || v === 'split' ? v : 'split';
  });
  const search = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const theme = useTheme();
  const online = useOnline();
  const install = useInstallPrompt();
  const { toast, show, dismiss } = useToast();

  useEffect(() => {
    if (!('indexedDB' in window)) {
      setError('This browser does not support IndexedDB.');
      return;
    }
    seedIfFirstRun(database).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [database]);

  useEffect(() => {
    if (selectedId) localStorage.setItem(SELECTED_KEY, selectedId);
    else localStorage.removeItem(SELECTED_KEY);
  }, [selectedId]);
  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);

  const selected = notes?.find((n) => n.id === selectedId) ?? null;

  const newNote = useCallback(async () => {
    const note = await addNote('', database);
    setQuery('');
    setSelectedId(note.id);
    setView((v) => (v === 'preview' ? 'write' : v));
  }, [database]);

  const deleteNote = async (note: Note) => {
    const removed = await removeNote(note.id, database);
    setSelectedId(null);
    if (!removed) return;
    show(`Deleted “${deriveTitle(removed.body)}”`, {
      label: 'Undo',
      run: () => {
        void putNotes([removed], database).then(() => setSelectedId(removed.id));
      },
    });
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    let added = 0;
    let skipped = 0;
    try {
      for (const file of files) {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.json')) {
          const result = parseBackup(JSON.parse(text));
          await putNotes(result.notes, database);
          added += result.notes.length;
          skipped += result.skipped;
        } else {
          await putNotes([createNote(text)], database);
          added++;
        }
      }
      show(`Imported ${added} ${added === 1 ? 'note' : 'notes'}${skipped ? `, skipped ${skipped} invalid` : ''}`);
    } catch (err) {
      show(`Import failed: ${err instanceof SyntaxError ? 'the file is not valid JSON.' : err instanceof Error ? err.message : 'unknown error'}`);
    }
  };

  const exportAll = () => {
    if (!notes?.length) return show('There are no notes to export yet.');
    download(`margin-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(toBackup(notes), null, 2), 'application/json');
    show(`Exported ${notes.length} notes`);
  };

  // Global shortcuts: Alt+N new note, "/" or Ctrl+Shift+F search, Ctrl+E switch editor/preview.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.altKey && !mod && e.code === 'KeyN') {
        e.preventDefault();
        void newNote();
      } else if ((e.key === '/' && !isTyping(e.target) && !mod) || (mod && e.shiftKey && e.code === 'KeyF')) {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      } else if (mod && !e.shiftKey && e.code === 'KeyE') {
        e.preventDefault();
        setView((v) => (v === 'preview' ? 'write' : 'preview'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newNote]);

  if (error) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <div role="alert" className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900 dark:bg-slate-900">
          <h1 className="text-lg font-bold">Storage is not available</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Margin keeps notes in your browser’s IndexedDB, and it could not be opened. Private windows and some strict privacy settings block it.
          </p>
          <p className="mt-3 rounded-lg bg-slate-100 p-2 font-mono text-xs text-slate-500 dark:bg-slate-800">{error}</p>
          <button type="button" onClick={() => location.reload()} className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700">
            Try again
          </button>
        </div>
      </main>
    );
  }

  const iconBtn =
    'inline-flex size-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-teal-500 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <aside className={`${selected ? 'hidden md:flex' : 'flex'} min-h-0 w-full flex-1 flex-col border-slate-200 bg-slate-50 md:w-80 md:flex-none md:border-r lg:w-88 dark:border-slate-800 dark:bg-slate-900/60`}>
        <header className="flex items-center gap-1 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <div className="mr-auto flex items-center gap-2">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
            <h1 className="text-base font-bold tracking-tight">Margin</h1>
            {!online && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" title="You are offline. Notes still save on this device.">
                <OfflineIcon width={12} height={12} /> Offline
              </span>
            )}
          </div>
          {install && (
            <button type="button" className={iconBtn} onClick={() => void install()} aria-label="Install app" title="Install app">
              <InstallIcon />
            </button>
          )}
          <button type="button" className={iconBtn} onClick={() => fileInput.current?.click()} aria-label="Import notes" title="Import .md files or a backup">
            <UploadIcon />
          </button>
          <button type="button" className={iconBtn} onClick={exportAll} aria-label="Export all notes" title="Export backup (.json)">
            <DownloadIcon />
          </button>
          <button type="button" className={iconBtn} onClick={theme.toggle} aria-label={theme.dark ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme.dark ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            type="button"
            onClick={() => void newNote()}
            aria-keyshortcuts="Alt+N"
            title="New note (Alt+N)"
            className="ml-1 inline-flex h-9 items-center gap-1 rounded-lg bg-teal-600 px-3 text-sm font-semibold text-white hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
          >
            <PlusIcon /> New
          </button>
          <input ref={fileInput} type="file" accept=".md,.markdown,.txt,.json,text/markdown,text/plain,application/json" multiple hidden onChange={(e) => void onImport(e)} data-testid="import-input" />
        </header>
        {notes === undefined ? (
          <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading notes">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          <Sidebar ref={search} notes={notes} selectedId={selected?.id ?? null} query={query} onQueryChange={setQuery} onSelect={setSelectedId} onNew={() => void newNote()} />
        )}
      </aside>

      <main className={`${selected ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-1 flex-col bg-white dark:bg-slate-950`}>
        {selected ? (
          <Editor
            key={selected.id}
            note={selected}
            view={view}
            onViewChange={setView}
            onChange={(body) => void saveBody(selected.id, body, database)}
            onBack={() => setSelectedId(null)}
            onTogglePin={() => void setPinned(selected.id, !selected.pinned, database)}
            onExport={() => download(fileNameFor(selected), selected.body, 'text/markdown')}
            onDelete={() => void deleteNote(selected)}
          />
        ) : (
          <div className="m-auto max-w-sm p-8 text-center text-slate-500 dark:text-slate-400">
            <p className="text-lg font-semibold text-slate-700 dark:text-slate-200">Pick a note or start a new one</p>
            <p className="mt-2 text-sm">Everything is saved on this device as you type, even without internet.</p>
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-left text-sm">
              {[
                ['Alt + N', 'New note'],
                ['/', 'Search'],
                ['Ctrl + E', 'Editor ↔ preview'],
                ['Ctrl + B / I / K', 'Bold, italic, link'],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt>
                    <kbd className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs dark:border-slate-700">{k}</kbd>
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </main>

      {!selected && notes && notes.length > 0 && (
        <button
          type="button"
          onClick={() => void newNote()}
          aria-label="New note"
          className="fixed right-5 bottom-5 inline-flex size-14 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg hover:bg-teal-700 md:hidden"
        >
          <PlusIcon width={24} height={24} />
        </button>
      )}
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

