import { useEffect, useState } from 'react';
import { ComparePage } from './components/ComparePage';
import { Header } from './components/Header';
import { Help } from './components/Help';
import { Icon } from './components/Icon';
import { ResultPage } from './components/ResultPage';
import { TextsPage } from './components/TextsPage';
import { DiffRunner } from './engine/runner';
import { openFiles } from './lib/files';
import { StoreContext, useApp, useAppStore } from './state/context';
import { save } from './state/storage';
import type { AppStore } from './state/store';

export default function App({ store }: { store: AppStore }) {
  return <StoreContext value={store}><Shell /></StoreContext>;
}

function Shell() {
  const page = useApp((s) => s.page);
  const message = useApp((s) => s.message);
  const say = useApp((s) => s.say);
  const [help, setHelp] = useState(false);
  useComparison();
  useSaving();
  const dropping = useFileDrop();

  return (
    <div className="relative flex h-full flex-col">
      <Header onHelp={() => setHelp(true)} />
      <div role="status">
        {message && (
          <p className="flex items-center gap-3 border-b border-line bg-warn py-1 pr-2 pl-4 text-sm text-ink">
            <span className="flex-1">{message}</span>
            <button type="button" className="btn btn-quiet btn-icon" aria-label="Close message" onClick={() => say(null)}><Icon name="close" /></button>
          </p>
        )}
      </div>
      {page === 'texts' ? <TextsPage /> : page === 'compare' ? <ComparePage /> : <ResultPage />}
      {help && <Help onClose={() => setHelp(false)} />}
      {dropping && (
        <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-2 text-center text-xl font-semibold">
          <p className="flex items-center justify-center bg-old-soft/95 p-4 text-old">Drop here to open as old</p>
          <p className="flex items-center justify-center bg-new-soft/95 p-4 text-new">Drop here to open as new</p>
        </div>
      )}
    </div>
  );
}

/** Compares again whenever a text or an option changes, after a short pause in typing. */
function useComparison() {
  const store = useAppStore();
  const a = useApp((s) => s.old.text);
  const b = useApp((s) => s.new.text);
  const options = useApp((s) => s.options);
  const [runner] = useState(() => new DiffRunner());

  useEffect(() => {
    const { finish, say } = store.getState();
    // A comparison may finish after the text has changed again. Its line numbers would be wrong then.
    let outdated = false;
    const timer = setTimeout(
      () => runner.run({ a, b, options }, (diff) => { if (!outdated) finish(diff); }, () => say('The comparison failed. Try smaller texts.')),
      store.getState().page === 'texts' ? 250 : 0,
    );
    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  }, [a, b, options, runner, store]);
  useEffect(() => () => runner.stop(), [runner]);
}

function useSaving() {
  const store = useAppStore();
  useEffect(() => {
    let timer = 0;
    const stop = store.subscribe((now, last) => {
      if (now.old === last.old && now.new === last.new && now.options === last.options && now.choices === last.choices) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => save(store.getState()), 400);
    });
    // Closing the tab right after a change should not lose it.
    const flush = () => {
      if (!timer) return;
      clearTimeout(timer);
      save(store.getState());
    };
    window.addEventListener('pagehide', flush);
    return () => {
      stop();
      clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
    };
  }, [store]);
}

/** Files can be dropped anywhere: one file goes to the half it is dropped on, two files fill both. */
function useFileDrop() {
  const store = useAppStore();
  const [dropping, setDropping] = useState(false);
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDropping(true);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDropping(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDropping(false);
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0) void openFiles(files, event.clientX < window.innerWidth / 2 ? 'old' : 'new', store.getState());
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [store]);
  return dropping;
}
