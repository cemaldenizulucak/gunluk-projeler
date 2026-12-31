import { useEffect, useMemo, useState } from 'react';
import { TextDoc } from '../engine/doc';
import { nameOf } from '../engine/merge';
import { BASE, type Peer } from '../net/peer';
import { Icon } from './Icon';
import { usePeer, whoClass } from './people';

/** Plays a copy back, change by change, in the order in which it received them. */
export function Replay({ peers }: { peers: [Peer, Peer] }) {
  const [whose, setWhose] = useState(0);
  const peer = peers[whose]!;
  const view = usePeer(peer);
  const { log } = peer.doc;
  const start = useMemo(() => {
    const first = log.findIndex((op) => op.id.site !== BASE);
    return first === -1 ? log.length : first;
  }, [log]);
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const at = Math.min(picked ?? log.length, log.length);

  useEffect(() => {
    if (!playing) return;
    // Long texts take bigger steps, so that it never lasts more than about ten seconds.
    const step = Math.max(1, Math.ceil((log.length - start) / 250));
    const timer = setInterval(() => {
      setPicked((now) => Math.min((now ?? start) + step, log.length));
    }, 40);
    return () => clearInterval(timer);
  }, [playing, log.length, start]);
  const running = playing && at < log.length;

  const { text, parts } = useMemo(() => {
    const doc = new TextDoc('replay');
    doc.receive(log.slice(0, at));
    const parts: { who: string | null; text: string }[] = [];
    for (const node of doc.visible()) {
      const who = node.id.site === BASE ? null : nameOf(node.id.site);
      const last = parts.at(-1);
      if (last?.who === who) last.text += node.ch;
      else parts.push({ who, text: node.ch });
    }
    return { text: doc.text, parts };
  }, [log, at]);

  if (log.length === start) return <p className="text-muted">Nothing has been changed yet.</p>;
  const last = log[at - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <select className="field" aria-label="Whose copy" value={whose} onChange={(event) => { setWhose(Number(event.target.value)); setPicked(null); setPlaying(false); }}>
          {peers.map((p, i) => <option key={p.name} value={i}>{p.name}’s copy</option>)}
        </select>
        <button
          className="btn btn-icon"
          aria-label={running ? 'Pause' : 'Play'}
          onClick={() => {
            if (!running && at >= log.length) setPicked(start);
            setPlaying(!running);
          }}
        >
          <Icon name={running ? 'pause' : 'play'} />
        </button>
        <input
          type="range" className="min-w-40 flex-1 accent-ink" aria-label="Point in time"
          min={start} max={log.length} value={at}
          aria-valuetext={`Change ${at - start} of ${log.length - start}`}
          onChange={(event) => { setPlaying(false); setPicked(Number(event.target.value)); }}
        />
        <span className="text-sm tabular-nums">
          {at - start} of {log.length - start}
          {last && at > start && <> · <span className={`name ${whoClass(nameOf(last.id.site))}`}>{nameOf(last.id.site)}</span></>}
        </span>
        <button className="btn" disabled={text === view.text} onClick={() => { peer.type(text, text.length); setPicked(null); setPlaying(false); }}>
          Go back to this
        </button>
      </div>
      <p className="max-w-prose font-text break-words whitespace-pre-wrap" data-testid="replay-text">
        {parts.map((part, i) => part.who ? <mark key={i} className={`tint text-ink ${whoClass(part.who)}`}>{part.text}</mark> : part.text)}
      </p>
    </div>
  );
}
