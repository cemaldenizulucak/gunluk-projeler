import { useRef } from 'react';
import { splitLines } from '../engine/text';
import { openFiles } from '../lib/files';
import { plural } from '../lib/words';
import { useApp, useAppStore } from '../state/context';
import type { Side } from '../state/store';
import { Icon } from './Icon';

export function TextsPage() {
  const swap = useApp((s) => s.swap);
  const setPage = useApp((s) => s.setPage);
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1">
        <Editor side="old" />
        <Editor side="new" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-bar px-4 py-2.5">
        <button type="button" className="btn" onClick={swap}><Icon name="swap" />Swap old and new</button>
        <p className="hidden text-sm text-muted md:block">Your texts stay in this browser. You can also drop files on this window.</p>
        <button type="button" className="btn ml-auto border-ink bg-ink text-page hover:bg-ink hover:opacity-85" onClick={() => setPage('compare')}>Compare</button>
      </div>
    </main>
  );
}

function Editor({ side }: { side: Side }) {
  const store = useAppStore();
  const doc = useApp((s) => s[side]);
  const setDoc = useApp((s) => s.setDoc);
  const file = useRef<HTMLInputElement>(null);
  const label = side === 'old' ? 'Old' : 'New';

  return (
    <section className="flex min-h-0 min-w-0 flex-col border-line not-last:border-b md:not-last:border-r md:not-last:border-b-0" aria-label={`${label} text`}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className={`text-sm font-semibold ${side === 'old' ? 'text-old' : 'text-new'}`}>{label}</span>
        <input
          className="h-9 min-w-0 flex-1 rounded-md border border-transparent px-2 text-base hover:border-line focus:border-edge md:text-sm"
          aria-label={`Name of the ${side} text`}
          value={doc.name}
          // The name is not compared, so the choices can stay.
          onChange={(event) => store.setState({ [side]: { ...doc, name: event.target.value } })}
        />
        <button type="button" className="btn btn-quiet" disabled={doc.text === ''} onClick={() => setDoc(side, { ...doc, text: '', eol: 'LF' })}>Clear</button>
        <button type="button" className="btn" onClick={() => file.current?.click()}>Open file</button>
        <input
          ref={file}
          type="file"
          className="hidden"
          aria-label={`File for the ${side} text`}
          onChange={(event) => {
            void openFiles([...(event.target.files ?? [])], side, store.getState());
            event.target.value = '';
          }}
        />
      </div>
      <textarea
        className="code min-h-0 w-full flex-1 resize-none bg-page px-4 py-3 text-base -outline-offset-2 md:text-[13px]"
        aria-label={`${label} text`}
        placeholder={`Paste the ${side} text here`}
        spellCheck={false}
        value={doc.text}
        onChange={(event) => setDoc(side, { ...doc, text: event.target.value })}
      />
      <p className="border-t border-line px-4 py-1.5 text-sm text-muted">
        {plural(splitLines(doc.text).length, 'line')}
        {doc.eol === 'CRLF' && ', Windows line endings (CRLF)'}
        {doc.eol === 'mixed' && ', mixed line endings, saved as LF'}
      </p>
    </section>
  );
}
