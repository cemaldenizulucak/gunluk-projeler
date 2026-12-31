import { pack, unpack } from '../engine/codec';
import { TextDoc, type CharNode, type Id, type Op } from '../engine/doc';
import { findEdit } from '../engine/edit';
import { nameOf, reportMerge, viewSpot, type MergeReport } from '../engine/merge';
import { UndoStack } from '../engine/undo';
import type { Bus, Message, OpenBus } from './bus';

export const MAX_LENGTH = 20_000;
const RETRY = 4000;

export interface Segment {
  text: string;
  /** null: part of the text everyone started from. */
  who: string | null;
}
export interface PeerView {
  text: string;
  segments: Segment[];
  selection: [number, number];
  /** Carets of the others, by text position. */
  carets: { who: string; site: string; at: number }[];
  online: boolean;
  /** Changes made or received since going offline. */
  unsent: number;
  others: string[];
  canUndo: boolean;
  canRedo: boolean;
  ready: boolean;
  reports: MergeReport[];
}
export interface PeerOptions {
  name: string;
  openBus: OpenBus;
  docId: string | null;
  owner: boolean;
  online?: boolean;
  ops?: Op[];
  unsent?: number;
  reports?: MergeReport[];
}

export const newSite = (name: string) => `${name}-${Math.random().toString(36).slice(2, 10)}`;

/** One person at one device: a full copy of the text, a connection and an undo stack. */
export class Peer {
  readonly name: string;
  readonly owner: boolean;
  doc: TextDoc;
  docId: string | null;
  online: boolean;
  /** Milliseconds each message spends on its way. */
  delay = 0;
  private undoStack: UndoStack;
  private bus: Bus;
  private reports: MergeReport[];
  private unsentBase: number;
  private selection: [Id | null, Id | null] = [null, null];
  /** Everyone heard from, with the last known caret. */
  private others = new Map<string, Id | null>();
  private held: Message[] | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private listeners = new Set<() => void>();
  private view: PeerView | null = null;

  constructor(options: PeerOptions) {
    this.name = options.name;
    this.owner = options.owner;
    this.docId = options.docId;
    this.online = options.online ?? true;
    this.reports = options.reports ?? [];
    this.doc = new TextDoc(newSite(options.name));
    this.doc.receive(options.ops ?? []);
    this.undoStack = new UndoStack(this.doc);
    this.unsentBase = this.doc.log.length - (options.unsent ?? 0);
    this.bus = options.openBus();
    this.bus.listen((message) => this.receive(message));
    if (this.online) this.sayHello();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** The same object until something changes, as useSyncExternalStore needs. */
  getView = (): PeerView => (this.view ??= this.buildView());

  /** The text field changed. Returns false if the text would get too long. */
  type(next: string, caret: number, now = Date.now()): boolean {
    if (next.length > MAX_LENGTH && next.length > this.doc.text.length) {
      this.changed();
      return false;
    }
    const edit = findEdit(this.doc.text, next, caret);
    if (!edit) return true;
    const ops = this.doc.replace(edit.from, edit.to, edit.text);
    this.undoStack.record(ops, now);
    const at = this.anchor(edit.from + edit.text.length);
    this.selection = [at, at];
    this.publish(ops);
    return true;
  }

  undo = () => this.afterUndo(this.undoStack.undo());
  redo = () => this.afterUndo(this.undoStack.redo());

  private afterUndo(result: { ops: Op[]; last: Id | null } | null) {
    if (!result) return;
    this.selection = [result.last, result.last];
    this.publish(result.ops);
  }

  select(from: number, to: number) {
    this.selection = [this.anchor(from), this.anchor(to)];
    this.changed();
    this.sendCaret();
  }

  /** While a character is being composed (Japanese, accents), a changing text field would break it. */
  hold(on: boolean) {
    if (on) this.held ??= [];
    else {
      const messages = this.held ?? [];
      this.held = null;
      messages.forEach((message) => this.receive(message));
    }
  }

  setOnline(on: boolean) {
    if (on === this.online) return;
    if (on) {
      this.online = true;
      this.unsentBase = this.doc.log.length;
      this.sayHello();
    } else {
      this.sendNow({ t: 'bye' });
      this.online = false;
      this.unsentBase = this.doc.log.length;
      this.others.clear();
    }
    this.changed();
  }

  /** Settle a spot: keep one person's words, or with null: leave all as it is. */
  settle(key: string, index: number, keep: string | null) {
    const spot = this.reports.find((report) => report.key === key)?.spots[index];
    if (!spot) return;
    const doomed: CharNode[] =
      keep === null
        ? []
        : spot.pieces
            .filter((piece) => piece.who !== keep)
            .flatMap((piece) => piece.ids.map((id) => this.doc.find(id)!))
            .filter((node) => !node.deletedBy.length);
    this.reports = this.reports.map((report) =>
      report.key !== key
        ? report
        : { ...report, spots: report.spots.map((s, i) => (i === index ? { ...s, settled: true } : s)) },
    );
    const ops = this.doc.remove(doomed);
    this.undoStack.record(ops, 0);
    this.publish(ops);
  }

  viewSpot = (key: string, index: number) => {
    const spot = this.reports.find((report) => report.key === key)?.spots[index];
    return spot ? viewSpot(this.doc, spot) : null;
  };

  close() {
    if (this.online) this.sendNow({ t: 'bye' });
    this.closed = true;
    clearTimeout(this.retry);
    this.bus.close();
  }

  private anchor(index: number): Id | null {
    const node = this.doc.nodeBefore(index);
    return node === this.doc.root ? null : node.id;
  }

  private publish(ops: Op[]) {
    if (ops.length && this.online) {
      this.send({ t: 'ops', seen: this.doc.seen(), ops: pack(ops), sync: false });
      this.unsentBase = this.doc.log.length;
    }
    this.sendCaret();
    this.changed();
  }

  private sayHello() {
    this.send({ t: 'hello', seen: this.doc.seen() });
    this.sendCaret();
  }

  private sendCaret() {
    if (this.online) this.send({ t: 'caret', at: this.selection[1] });
  }

  private send(body: Body) {
    if (!this.delay) return this.sendNow(body);
    setTimeout(() => this.sendNow(body), this.delay);
  }

  private sendNow(body: Body) {
    // A message still on its way when the connection drops is lost. The next hello makes up for it.
    if (this.closed || !this.online) return;
    this.bus.send({ ...body, site: this.doc.site, docId: this.docId, owner: this.owner } as Message);
  }

  private receive(message: Message) {
    if (this.closed || !this.online) return;
    if (this.held) return void this.held.push(message);
    if (message.docId !== this.docId) return this.meetOtherDocument(message);

    if (message.t === 'bye') this.others.delete(message.site);
    else if (message.t === 'caret') this.others.set(message.site, message.at);
    else {
      if (!this.others.has(message.site)) this.others.set(message.site, null);
      if (message.t === 'hello') {
        this.send({ t: 'ops', seen: this.doc.seen(), ops: pack(this.doc.opsNotIn(message.seen)), sync: true });
        this.sendCaret();
      } else this.takeOps(message);
    }
    this.unsentBase = this.doc.log.length;
    this.changed();
  }

  private takeOps(message: Extract<Message, { t: 'ops' }>) {
    const mine = message.sync ? this.doc.opsNotIn(message.seen) : [];
    const theirs = this.doc.receive(unpack(message.ops));
    if (mine.length) {
      this.send({ t: 'ops', seen: this.doc.seen(), ops: pack(mine), sync: true });
      if (theirs.length) this.reports = [reportMerge(this.doc, mine, theirs, Date.now()), ...this.reports].slice(0, 20);
    }
    clearTimeout(this.retry);
    if (this.doc.waitingCount) this.retry = setTimeout(() => this.sayHello(), RETRY);
  }

  /** The main window decides which document is open. Guests follow it. */
  private meetOtherDocument(message: Message) {
    if (this.owner) {
      if (message.t === 'hello') this.sayHello();
      return;
    }
    if (!message.owner || message.t === 'bye') return;
    this.docId = message.docId;
    this.doc = new TextDoc(newSite(this.name));
    this.undoStack = new UndoStack(this.doc);
    this.reports = [];
    this.others.clear();
    this.selection = [null, null];
    this.unsentBase = 0;
    this.sayHello();
    this.changed();
  }

  private changed() {
    this.view = null;
    this.listeners.forEach((listener) => listener());
  }

  private buildView(): PeerView {
    const { doc } = this;
    const segments: Segment[] = [];
    for (const node of doc.visible()) {
      const who = node.id.site === BASE ? null : nameOf(node.id.site);
      const last = segments.at(-1);
      if (last && last.who === who) last.text += node.ch;
      else segments.push({ who, text: node.ch });
    }
    const indexOf = (id: Id | null) => {
      const node = doc.find(id);
      return node ? doc.indexAfter(node) : null;
    };
    return {
      text: doc.text,
      segments,
      selection: [indexOf(this.selection[0]) ?? 0, indexOf(this.selection[1]) ?? 0],
      carets: [...this.others].flatMap(([site, id]) => {
        const at = indexOf(id);
        return at === null || id === null ? [] : [{ site, who: nameOf(site), at }];
      }),
      online: this.online,
      unsent: this.online ? 0 : doc.log.length - this.unsentBase,
      others: [...this.others.keys()].map(nameOf),
      canUndo: this.undoStack.canUndo,
      canRedo: this.undoStack.canRedo,
      ready: this.docId !== null,
      reports: this.reports,
    };
  }
}

/** The site that "wrote" the starting text. */
export const BASE = 'base';

type Body = Message extends infer M ? (M extends Message ? Omit<M, 'site' | 'docId' | 'owner'> : never) : never;
