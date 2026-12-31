import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MAX_LENGTH, type Peer } from '../net/peer';
import { Icon } from './Icon';
import { plural, usePeer, whoClass } from './people';
import { Copy } from './Sheet';

export interface Jump {
  from: number;
  to: number;
}

export function Pane({ peer, jump = null }: { peer: Peer; jump?: Jump | null }) {
  const view = usePeer(peer);
  const field = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  const [tooLong, setTooLong] = useState(false);

  // A change from elsewhere moves the text under the caret. Put the caret back beside its character.
  const [from, to] = view.selection;
  useLayoutEffect(() => {
    const el = field.current;
    if (!el || composing.current || document.activeElement !== el) return;
    if (el.selectionStart !== from || el.selectionEnd !== to) el.setSelectionRange(from, to);
    // Only when the text changed: the person moving the caret must not be fought.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.text]);

  useEffect(() => {
    if (!jump) return;
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(jump.from, jump.to);
    scroller.current?.querySelector('[data-target]')?.scrollIntoView({ block: 'center' });
  }, [jump]);

  // Undo from the browser's own menu.
  useEffect(() => {
    const el = field.current;
    const listener = (event: InputEvent) => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      event.preventDefault();
      if (event.inputType === 'historyUndo') peer.undo();
      else peer.redo();
    };
    el?.addEventListener('beforeinput', listener);
    return () => el?.removeEventListener('beforeinput', listener);
  }, [peer]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) peer.redo();
    else peer.undo();
  };

  const save = () => {
    const url = URL.createObjectURL(new Blob([view.text], { type: 'text/plain' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `meanwhile-${peer.name.toLowerCase()}.txt` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-label={`${peer.name}'s copy`} className={`flex min-h-0 min-w-0 flex-col ${whoClass(peer.name)}`}>
      <header className="flex h-13 shrink-0 items-center gap-1 border-b border-line px-5 sm:px-8">
        <h2 className="name mr-auto truncate text-base">{peer.name}</h2>
        <button className="btn btn-quiet btn-icon" onClick={peer.undo} disabled={!view.canUndo} aria-label={`Undo ${peer.name}'s last change`}>
          <Icon name="undo" />
        </button>
        <button className="btn btn-quiet btn-icon" onClick={peer.redo} disabled={!view.canRedo} aria-label={`Redo ${peer.name}'s change`}>
          <Icon name="redo" />
        </button>
        <button className="btn btn-quiet btn-icon" onClick={save} disabled={!view.text} aria-label={`Save ${peer.name}'s copy as a text file`}>
          <Icon name="save" />
        </button>
        <button role="switch" aria-checked={view.online} aria-label={`${peer.name} online`} className="switch ml-2" onClick={() => peer.setOnline(!view.online)}>
          <i aria-hidden />
          <span className="w-13 text-left">{view.online ? 'Online' : 'Offline'}</span>
        </button>
      </header>
      {tooLong && <p role="alert" className="bg-hover px-5 py-2 text-sm sm:px-8">That did not fit. A text can have up to {plural(MAX_LENGTH, 'character')}.</p>}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
        <div className="sheet">
          <Copy segments={view.segments} carets={view.carets} target={jump?.from ?? null} />
          <textarea
            ref={field}
            value={view.text}
            aria-label={`Text of ${peer.name}`}
            placeholder={view.ready ? 'Write something…' : ''}
            readOnly={!view.ready}
            spellCheck={false}
            onChange={(event) => setTooLong(!peer.type(event.target.value, event.target.selectionEnd))}
            onSelect={(event) => {
              const { selectionStart, selectionEnd } = event.currentTarget;
              if (selectionStart !== from || selectionEnd !== to) peer.select(selectionStart, selectionEnd);
            }}
            onKeyDown={onKeyDown}
            onCompositionStart={() => {
              composing.current = true;
              peer.hold(true);
            }}
            onCompositionEnd={() => {
              composing.current = false;
              peer.hold(false);
            }}
          />
        </div>
      </div>
    </section>
  );
}
