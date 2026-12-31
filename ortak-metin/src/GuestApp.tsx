import { Pane } from './components/Pane';
import { plural, usePeer } from './components/people';
import { Logo, ThemeButton } from './components/ThemeButton';
import type { Peer } from './net/peer';

/** An extra window: one person, one copy. */
export function GuestApp({ peer }: { peer: Peer }) {
  const view = usePeer(peer);
  const others = [...new Set(view.others)];
  let status = `Connected to ${others.join(', ')}`;
  if (!view.ready) status = 'Waiting for the main window. Open it and connect Ada or Ben there.';
  else if (!view.online) status = view.unsent ? `${plural(view.unsent, 'change')} waiting to be sent` : 'Offline. You can keep writing.';
  else if (!others.length) status = 'Nobody else is connected';

  return (
    <div className="flex h-full flex-col">
      <header className="on-band flex shrink-0 flex-wrap items-center gap-x-4 bg-band px-5 py-2.5 sm:px-8">
        <h1><Logo /></h1>
        <p role="status" className="text-sm">{status}</p>
        <div className="ml-auto"><ThemeButton /></div>
      </header>
      <main className="mx-auto grid min-h-0 w-full max-w-4xl flex-1">
        <Pane key={peer.doc.site} peer={peer} />
      </main>
    </div>
  );
}
