import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { Characters } from './components/Characters';
import { Checks, useReports } from './components/Checks';
import { Pane, type Jump } from './components/Pane';
import { Replay } from './components/Replay';
import { Seam } from './components/Seam';
import { Logo, ThemeButton } from './components/ThemeButton';
import type { Peer } from './net/peer';
import type { Room } from './net/room';

const TABS = ['check', 'replay', 'characters'] as const;
type Tab = (typeof TABS)[number];

export function App({ room }: { room: Room }) {
  const { peers, previous, saveFailed } = useSyncExternalStore(room.subscribe, room.getView);
  const [jump, setJump] = useState<(Jump & { peer: Peer }) | null>(null);

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      <header className="on-band flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-band px-5 py-2.5 sm:px-8">
        <h1><Logo /></h1>
        <p className="order-last w-full text-sm lg:order-none lg:w-auto">Write apart, merge without a server.</p>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn btn-quiet" onClick={() => room.start('empty')}>New</button>
          <button className="btn btn-quiet" onClick={() => room.start('example')}>Example</button>
          <ThemeButton />
        </div>
      </header>
      {(previous || saveFailed) && (
        <div role="status" className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-2 text-sm sm:px-8">
          {saveFailed && <span>This browser has no room to save the text. Save your copy as a file.</span>}
          {previous && (
            <>
              <span className="mr-2">The previous text was replaced.</span>
              <button className="btn" onClick={() => room.restore()}>Bring it back</button>
              <button className="btn btn-quiet" onClick={() => room.forgetPrevious()}>Dismiss</button>
            </>
          )}
        </div>
      )}
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_192px_minmax(0,1fr)]">
          <Pane key={peers[0].doc.site} peer={peers[0]} jump={jump?.peer === peers[0] ? jump : null} />
          <Seam room={room} />
          <Pane key={peers[1].doc.site} peer={peers[1]} jump={jump?.peer === peers[1] ? jump : null} />
        </div>
        <Drawer key={peers[0].doc.site} room={room} onJump={setJump} />
      </main>
    </div>
  );
}

function Drawer({ room, onJump }: { room: Room; onJump: (jump: Jump & { peer: Peer }) => void }) {
  const [tab, setTab] = useState<Tab>('check');
  const bar = useRef<HTMLDivElement>(null);
  const reports = useReports(room);
  const { peers } = room.getView();
  const open = reports.reduce((sum, { spots }) => sum + spots.length, 0);
  const names: Record<Tab, string> = { check: open ? `To check (${open})` : 'To check', replay: 'Replay', characters: 'Characters' };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!;
    setTab(next);
    bar.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  };

  return (
    <section aria-label="Details" className="flex shrink-0 flex-col border-t border-edge lg:h-[34%] lg:min-h-60">
      <div ref={bar} role="tablist" aria-label="Details" className="flex shrink-0 gap-6 border-b border-line px-5 sm:px-8" onKeyDown={onKeyDown}>
        {TABS.map((name) => (
          <button key={name} id={`tab-${name}`} role="tab" className="tab" aria-selected={tab === name} aria-controls="drawer" tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)}>
            {names[name]}
          </button>
        ))}
      </div>
      <div id="drawer" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-8">
        {tab === 'check' && (
          <Checks
            reports={reports}
            onSettle={(key, index, keep) => {
              // Only one copy makes the change, the other one receives it. Both remember that it is settled.
              const owners = peers.filter((peer) => peer.getView().reports.some((report) => report.key === key));
              owners.forEach((peer, i) => peer.settle(key, index, i === 0 ? keep : null));
            }}
            onJump={(peer, { from, to }) => onJump({ peer, from, to })}
          />
        )}
        {tab === 'replay' && <Replay peers={peers} />}
        {tab === 'characters' && <Characters peer={peers[0]} />}
      </div>
    </section>
  );
}
