import { useState, type KeyboardEvent } from 'react';
import type { CharNode, Id } from '../engine/doc';
import { pack } from '../engine/codec';
import { nameOf } from '../engine/merge';
import { BASE, type Peer } from '../net/peer';
import { plural, usePeer, whoClass } from './people';

const PAGE = 1200;
const label = (id: Id) => `${id.site === BASE ? 'start' : nameOf(id.site)} ${id.n}`;
const show = (ch: string) => (ch === '\n' ? '↵' : ch === ' ' ? '␣' : ch);

/** What is really stored: every character with its id, the deleted ones included. */
export function Characters({ peer }: { peer: Peer }) {
  usePeer(peer);
  const [picked, setPicked] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const nodes = [...peer.doc.all()];
  if (!nodes.length) return <p className="text-muted">No characters yet.</p>;

  const shown = nodes.slice(0, limit);
  const at = Math.min(picked, shown.length - 1);
  const node = shown[at]!;
  const deleted = nodes.filter((n) => n.deletedBy.length).length;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 10, ArrowLeft: -1, ArrowUp: -10 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(shown.length - 1, at + step));
    setPicked(next);
    document.getElementById(`char-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[1fr_300px]">
      <div>
        <div
          role="listbox" tabIndex={0} aria-label={`Characters in ${peer.name}'s copy`} aria-activedescendant={`char-${at}`}
          onKeyDown={onKeyDown} className="flex flex-wrap font-text text-[15px] leading-6"
        >
          {shown.map((n, i) => (
            <span
              key={`${n.id.site}:${n.id.n}`} id={`char-${i}`} role="option" aria-selected={i === at}
              aria-label={`${n.ch === '\n' ? 'new line' : n.ch === ' ' ? 'space' : n.ch}${n.deletedBy.length ? ', deleted' : ''}`}
              onClick={() => setPicked(i)}
              className={`min-w-4 cursor-pointer px-px text-center aria-selected:outline-2 aria-selected:outline-ink ${n.id.site === BASE ? '' : `tint ${whoClass(nameOf(n.id.site))}`} ${n.deletedBy.length ? 'text-muted line-through opacity-70' : ''}`}
            >
              {show(n.ch)}
            </span>
          ))}
        </div>
        {nodes.length > limit && <button className="btn mt-3" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
      </div>
      <div className="text-sm lg:sticky lg:top-0 lg:self-start">
        <Details node={node} />
        <p className="mt-4 text-muted">
          {peer.name}’s copy keeps {plural(nodes.length, 'character')}, {deleted.toLocaleString('en')} of them deleted. {plural(peer.doc.log.length, 'change')} saved as {plural(pack(peer.doc.log).length, 'block')}.
        </p>
      </div>
    </div>
  );
}

function Details({ node }: { node: CharNode }) {
  const parent = node.parent!;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1" aria-live="polite">
      <dt className="text-muted">Character</dt><dd className="font-text">{show(node.ch)}</dd>
      <dt className="text-muted">Id</dt><dd>{label(node.id)}</dd>
      <dt className="text-muted">Hangs</dt>
      <dd>{parent.ch ? <>{node.side === 'r' ? 'to the right of' : 'to the left of'} <span className="font-text">{show(parent.ch)}</span> ({label(parent.id)})</> : 'at the start'}</dd>
      <dt className="text-muted">Deleted by</dt>
      <dd>{node.deletedBy.length ? [...new Set(node.deletedBy.map((id) => nameOf(id.site)))].join(' and ') : 'nobody'}</dd>
    </dl>
  );
}
