import { pack, unpack, type Packed } from '../engine/codec';
import { TextDoc, type Op } from '../engine/doc';
import type { MergeReport } from '../engine/merge';
import type { OpenBus } from './bus';
import { BASE, Peer } from './peer';
import { EXAMPLE_TEXT, exampleEdits } from './example';

const STORE_KEY = 'meanwhile:document';
export const PEOPLE = ['Ada', 'Ben'] as const;

interface SavedPane {
  online: boolean;
  unsent: number;
  ops: Packed[];
  reports: MergeReport[];
}
export interface Saved {
  version: 1;
  docId: string;
  panes: [SavedPane, SavedPane];
}
export interface RoomView {
  peers: [Peer, Peer];
  /** Set after a new document was started, so that the old one can come back. */
  previous: Saved | null;
  saveFailed: boolean;
}

/** The main window: two people side by side, saved in this browser. */
export class Room {
  private openBus: OpenBus;
  private storage: Storage | null;
  private docId = '';
  private delay = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private view: RoomView;

  constructor(openBus: OpenBus, storage: Storage | null) {
    this.openBus = openBus;
    this.storage = storage;
    this.view = { peers: this.open(this.load() ?? example()), previous: null, saveFailed: false };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getView = () => this.view;

  start(kind: 'example' | 'empty') {
    this.swap(kind === 'example' ? example() : empty(), this.snapshot());
  }

  restore() {
    if (this.view.previous) this.swap(this.view.previous, null);
  }

  forgetPrevious() {
    this.update({ previous: null });
  }

  setDelay(ms: number) {
    this.delay = ms;
    for (const peer of this.view.peers) peer.delay = ms;
  }

  /** Changes that one copy has and the other does not: [for Ben, for Ada]. */
  gap(): [number, number] {
    const [a, b] = this.view.peers;
    return [a.doc.countNotIn(b.doc.seen()), b.doc.countNotIn(a.doc.seen())];
  }

  save = () => {
    clearTimeout(this.timer);
    this.timer = undefined;
    let failed = false;
    try {
      this.storage?.setItem(STORE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      failed = true;
    }
    if (failed !== this.view.saveFailed) this.update({ saveFailed: failed });
  };

  close() {
    this.save();
    this.view.peers.forEach((peer) => peer.close());
  }

  private swap(next: Saved, previous: Saved | null) {
    this.view.peers.forEach((peer) => peer.close());
    this.update({ peers: this.open(next), previous });
    this.save();
  }

  private update(change: Partial<RoomView>) {
    this.view = { ...this.view, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private open(saved: Saved): [Peer, Peer] {
    this.docId = saved.docId;
    const [a, b] = PEOPLE.map((name, i) => {
      const pane = saved.panes[i]!;
      const peer = new Peer({
        name,
        openBus: this.openBus,
        docId: saved.docId,
        owner: true,
        online: pane.online,
        unsent: pane.unsent,
        reports: pane.reports,
        ops: unpack(pane.ops),
      });
      peer.delay = this.delay;
      peer.subscribe(() => (this.timer ??= setTimeout(this.save, 400)));
      return peer;
    });
    return [a!, b!];
  }

  private snapshot(): Saved {
    const [a, b] = this.view.peers.map((peer): SavedPane => {
      const { online, unsent, reports } = peer.getView();
      return { online, unsent, reports, ops: pack(peer.doc.log) };
    });
    return { version: 1, docId: this.docId, panes: [a!, b!] };
  }

  private load(): Saved | null {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORE_KEY) ?? 'null') as Saved | null;
      if (saved?.version !== 1 || saved.panes.length !== 2) return null;
      // A damaged log would leave gaps. Better to notice it here than while typing.
      for (const pane of saved.panes) {
        const doc = new TextDoc('check');
        const ops = unpack(pane.ops);
        if (doc.receive(ops).length !== ops.length) return null;
      }
      return saved;
    } catch {
      return null;
    }
  }
}

const newDocId = () => Math.random().toString(36).slice(2);

function empty(): Saved {
  const pane = (): SavedPane => ({ online: true, unsent: 0, ops: [], reports: [] });
  return { version: 1, docId: newDocId(), panes: [pane(), pane()] };
}

/** Opens in the middle of the story: both were offline and both changed the plan. */
function example(): Saved {
  const base = new TextDoc(BASE);
  const start: Op[] = base.replace(0, 0, EXAMPLE_TEXT);
  const [a, b] = PEOPLE.map((name): SavedPane => {
    const doc = new TextDoc(`${name}-example`);
    doc.receive(start);
    for (const { after, remove = '', add = '' } of exampleEdits[name]) {
      const from = doc.text.indexOf(after) + after.length;
      doc.replace(from, from + remove.length, add);
    }
    return { online: false, unsent: doc.log.length - start.length, ops: pack(doc.log), reports: [] };
  });
  return { version: 1, docId: newDocId(), panes: [a!, b!] };
}
