import { useDeferredValue, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { applyFormat, continueList, toggleTask, type EditResult, type FormatKind } from '../lib/format';
import { noteStats, relativeTime, type Note } from '../lib/notes';
import { BackIcon, DownloadIcon, PinIcon, TrashIcon } from './Icons';
import { Preview } from './Preview';

export type ViewMode = 'write' | 'split' | 'preview';

interface Props {
  note: Note;
  view: ViewMode;
  onViewChange: (v: ViewMode) => void;
  onChange: (body: string) => void;
  onBack: () => void;
  onTogglePin: () => void;
  onExport: () => void;
  onDelete: () => void;
}

const TOOLS: { kind: FormatKind; label: string; text: string; hint?: string }[] = [
  { kind: 'heading', label: 'Heading', text: 'H' },
  { kind: 'bold', label: 'Bold', text: 'B', hint: 'Ctrl+B' },
  { kind: 'italic', label: 'Italic', text: 'I', hint: 'Ctrl+I' },
  { kind: 'strike', label: 'Strikethrough', text: 'S' },
  { kind: 'code', label: 'Inline code', text: '</>' },
  { kind: 'link', label: 'Link', text: '🔗', hint: 'Ctrl+K' },
  { kind: 'list', label: 'Bulleted list', text: '•' },
  { kind: 'task', label: 'Task list', text: '☑' },
  { kind: 'quote', label: 'Quote', text: '❝' },
];

const VIEWS: { id: ViewMode; label: string; className?: string }[] = [
  { id: 'write', label: 'Write' },
  { id: 'split', label: 'Split', className: 'hidden lg:block' },
  { id: 'preview', label: 'Preview' },
];

/** Keyed by note id in the parent, so local text state resets when another note is opened. */
export function Editor({ note, view, onViewChange, onChange, onBack, onTogglePin, onExport, onDelete }: Props) {
  const [text, setText] = useState(note.body);
  const deferred = useDeferredValue(text); // keeps typing smooth on long notes
  const area = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);
  const stats = noteStats(text);

  useLayoutEffect(() => {
    const sel = pendingSelection.current;
    if (sel && area.current) {
      area.current.focus();
      area.current.setSelectionRange(sel[0], sel[1]);
      pendingSelection.current = null;
    }
  });

  const update = (next: string) => {
    setText(next);
    onChange(next);
  };
  const apply = (r: EditResult) => {
    pendingSelection.current = [r.selStart, r.selEnd];
    update(r.text);
  };
  const format = (kind: FormatKind) => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    apply(applyFormat(text, start, end, kind));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && !e.shiftKey && !e.altKey && (key === 'b' || key === 'i' || key === 'k')) {
      e.preventDefault();
      format(key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'link');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      const el = e.currentTarget;
      if (el.selectionStart !== el.selectionEnd) return;
      const r = continueList(text, el.selectionStart);
      if (r) {
        e.preventDefault();
        apply(r);
      }
    }
  };

  const showEditor = view !== 'preview';
  const showPreview = view !== 'write';
  const btn =
    'inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-teal-500 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label="Note editor">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-2 py-1.5 dark:border-slate-800">
        <button type="button" className={`${btn} md:hidden`} onClick={onBack} aria-label="Back to notes">
          <BackIcon />
        </button>
        <div role="toolbar" aria-label="Formatting" className={`flex flex-wrap items-center ${showEditor ? '' : 'invisible'}`}>
          {TOOLS.map((t) => (
            <button
              key={t.kind}
              type="button"
              className={`${btn} ${t.kind === 'italic' ? 'italic' : ''} ${t.kind === 'strike' ? 'line-through' : ''}`}
              title={t.hint ? `${t.label} (${t.hint})` : t.label}
              aria-label={t.label}
              onMouseDown={(e) => e.preventDefault()} // keep the textarea selection
              onClick={() => format(t.kind)}
            >
              {t.text}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <div role="radiogroup" aria-label="View" className="mr-1 flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={view === v.id}
                onClick={() => onViewChange(v.id)}
                className={`${v.className ?? ''} rounded-md px-2.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-teal-500 ${
                  view === v.id ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <button type="button" className={`${btn} ${note.pinned ? 'text-teal-600 dark:text-teal-400' : ''}`} onClick={onTogglePin} aria-pressed={note.pinned} aria-label={note.pinned ? 'Unpin note' : 'Pin note'} title={note.pinned ? 'Unpin' : 'Pin to top'}>
            <PinIcon fill={note.pinned ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className={btn} onClick={onExport} aria-label="Download as Markdown" title="Download .md">
            <DownloadIcon />
          </button>
          <button type="button" className={`${btn} hover:text-rose-600`} onClick={onDelete} aria-label="Delete note" title="Delete">
            <TrashIcon />
          </button>
        </div>
      </div>

      <div className={`grid min-h-0 flex-1 ${view === 'split' ? 'lg:grid-cols-2' : ''}`}>
        {showEditor && (
          <textarea
            ref={area}
            value={text}
            onChange={(e) => update(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Note text (Markdown)"
            placeholder={'# Title\n\nStart writing in Markdown… add #tags anywhere.'}
            spellCheck
            autoFocus={!note.body}
            className={`h-full min-h-0 w-full resize-none bg-transparent px-5 py-4 font-mono text-[15px] leading-7 outline-none placeholder:text-slate-400 sm:px-8 ${
              view === 'split' ? 'border-slate-200 lg:border-r dark:border-slate-800' : 'mx-auto max-w-3xl'
            }`}
          />
        )}
        {showPreview && (
          <div className={`min-h-0 overflow-y-auto px-5 py-4 sm:px-8 ${view === 'split' ? 'hidden lg:block' : 'mx-auto w-full max-w-3xl'}`} aria-label="Preview" role="region">
            <Preview source={deferred} onToggleTask={(i) => update(toggleTask(text, i))} />
          </div>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400" aria-label="Note statistics">
        <span>{stats.words.toLocaleString('en')} words</span>
        <span>{stats.minutes} min read</span>
        {stats.tasksTotal > 0 && (
          <span>
            {stats.tasksDone}/{stats.tasksTotal} tasks
          </span>
        )}
        <span className="ml-auto" aria-live="polite">
          Saved · edited {relativeTime(note.updatedAt)}
        </span>
      </footer>
    </section>
  );
}
