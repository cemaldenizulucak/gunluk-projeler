import { useEffect, useEffectEvent, useRef, useState, type DragEvent } from 'react';
import { ChallengeBar } from './components/ChallengeBar';
import { Editor, type EditorHandle } from './components/Editor';
import { Header } from './components/Header';
import { Icon } from './components/Icon';
import { ImportDialog, type CsvFile } from './components/ImportDialog';
import { Results } from './components/Results';
import { Sidebar } from './components/Sidebar';
import { Splitter } from './components/Splitter';
import { Toolbar } from './components/Toolbar';
import { identifier } from './engine/tokenizer';
import type { DbClient } from './engine/types';
import { decodeText } from './lib/format';
import { encodeShare } from './lib/share';
import { readSetting, writeSetting } from './lib/storage';
import { StoreContext, useApp } from './state/context';
import type { AppStore } from './state/store';

const SQLITE_HEADER = 'SQLite format 3\0';
const MAX_FILE = 100 * 1024 * 1024;

function NoticeBar() {
  const notice = useApp((s) => s.notice);
  const pending = useApp((s) => s.pendingFile);
  const notify = useApp((s) => s.notify);
  const answer = useApp((s) => s.answerPendingFile);
  if (pending) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line bg-warn-soft px-4 py-2 text-sm">
        <span>Opening {pending.name} replaces everything in My database.</span>
        <button type="button" className="btn" onClick={() => void answer(true)}>Replace</button>
        <button type="button" className="btn" onClick={() => void answer(false)}>Cancel</button>
      </div>
    );
  }
  if (!notice) return null;
  return (
    <div role={notice.tone === 'error' ? 'alert' : 'status'} className={`flex items-center gap-3 border-b border-line px-4 py-2 text-sm ${notice.tone === 'error' ? 'bg-bad-soft text-bad' : 'bg-sunken'}`}>
      <span className="flex-1">{notice.text}</span>
      <button type="button" className="rounded p-1 hover:bg-panel" aria-label="Dismiss" onClick={() => notify(null)}><Icon name="close" className="size-3.5" /></button>
    </div>
  );
}

function Workbench({ client }: { client: DbClient }) {
  const db = useApp((s) => s.db);
  const draft = useApp((s) => s.drafts[s.db]);
  const schema = useApp((s) => s.schema);
  const output = useApp((s) => s.output);
  const challenge = useApp((s) => s.challenge);
  const idle = useApp((s) => s.status === 'idle');
  const { setDraft, run, explain, check, chooseChallenge, openFile, notify } = useApp((s) => s);

  const editor = useRef<EditorHandle>(null);
  const [csv, setCsv] = useState<CsvFile | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [split, setSplit] = useState(() => readSetting('split', (v) => (typeof v === 'number' && v >= 15 && v <= 80 ? v : undefined), 45));

  const error = output?.error ?? null;
  const cursor = () => editor.current?.cursor() ?? 0;
  const runCurrent = () => {
    const selection = editor.current?.selection();
    void run(selection ? { selection } : { cursor: cursor() });
  };

  const openAny = async (file: File) => {
    if (file.size > MAX_FILE) {
      notify({ tone: 'error', text: `${file.name} is larger than 100 MB, which is too much for a browser tab.` });
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Trust the content, not the extension.
    const header = String.fromCharCode(...bytes.subarray(0, SQLITE_HEADER.length));
    if (header === SQLITE_HEADER) await openFile(bytes, file.name);
    else if (bytes.subarray(0, 1024).includes(0)) notify({ tone: 'error', text: `${file.name} is not a CSV or SQLite file.` });
    else setCsv({ name: file.name, text: decodeText(bytes) });
  };

  const share = async () => {
    const link = `${location.origin}${location.pathname}${encodeShare(db, draft)}`;
    try {
      await navigator.clipboard.writeText(link);
      notify({ tone: 'info', text: db === 'own' ? 'Link copied. It holds the text of your queries, not your tables.' : 'Link copied. It holds the database name and the text in the editor.' });
    } catch {
      notify({ tone: 'error', text: 'The browser did not allow copying the link.' });
    }
  };

  // In an effect, because choosing a task can switch the database, and with it the text in the editor.
  const startTask = useEffectEvent(() => {
    const heading = challenge && `-- ${challenge.title}\n`;
    if (heading && !draft.includes(heading)) editor.current?.append(heading, 'end');
    else if (heading) editor.current?.focus();
  });
  useEffect(() => startTask(), [challenge]);

  const sidebar = (
    <Sidebar
      onInsert={(text) => {
        setDrawer(false);
        editor.current?.insert(text);
      }}
      onPreview={(table) => {
        if (!idle) return;
        setDrawer(false);
        const query = `SELECT * FROM ${identifier(table)} LIMIT 100;`;
        const existing = draft.indexOf(query);
        if (existing >= 0) editor.current?.select(existing, existing);
        else editor.current?.append(query);
        runCurrent();
      }}
      onChoose={(next) => {
        setDrawer(false);
        void chooseChallenge(next);
      }}
      onUse={(entry) => {
        setDrawer(false);
        editor.current?.append(entry.sql + (entry.sql.trimEnd().endsWith(';') ? '' : ';'));
      }}
    />
  );

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && idle) void openAny(file);
  };

  return (
    <div
      className="flex h-dvh flex-col"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <Header onFile={(file) => void openAny(file)} onBrowse={() => setDrawer(true)} />
      <NoticeBar />
      <div className="flex min-h-0 flex-1">
        <aside aria-label="Database" className="hidden w-72 shrink-0 border-r border-line lg:block">{sidebar}</aside>
        <main className="flex min-w-0 flex-1 flex-col">
          {challenge && <ChallengeBar key={challenge.id} challenge={challenge} onCheck={() => void check(cursor())} />}
          <div className="flex min-h-0 flex-1 flex-col">
            <div style={{ height: `${split}%` }} className="min-h-0 shrink-0">
              <Editor ref={editor} value={draft} schema={schema} error={error} onChange={setDraft} onRun={runCurrent} onRunAll={() => void run({})} />
            </div>
            <Splitter
              value={split}
              onChange={(percent) => {
                setSplit(percent);
                writeSetting('split', percent);
              }}
            />
            <Toolbar onRun={runCurrent} onRunAll={() => void run({})} onExplain={() => void explain(cursor())} onShare={() => void share()} />
            <section aria-label="Results" className="flex min-h-0 flex-1 flex-col bg-panel">
              <Results output={output} onShow={(from, to) => editor.current?.select(from, to)} />
            </section>
          </div>
        </main>
      </div>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" onKeyDown={(event) => event.key === 'Escape' && setDrawer(false)}>
          <button type="button" aria-label="Close panel" autoFocus className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(20rem,85vw)] shadow-2xl">{sidebar}</div>
        </div>
      )}
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-xl border-2 border-dashed border-accent bg-panel/90 text-lg font-semibold">
          Drop a CSV or SQLite file
        </div>
      )}
      {csv && <ImportDialog file={csv} client={client} onClose={() => setCsv(null)} />}
    </div>
  );
}

export default function App({ store, client }: { store: AppStore; client: DbClient }) {
  useEffect(() => {
    // Read the link once and clean the address, so a reload does not overwrite new edits.
    const { hash } = location;
    if (hash) history.replaceState(null, '', location.pathname + location.search);
    void store.getState().start(hash);
  }, [store]);
  return (
    <StoreContext value={store}>
      <Workbench client={client} />
    </StoreContext>
  );
}
