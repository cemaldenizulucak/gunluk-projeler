import { TextDoc } from '../engine/doc';
import { memoryNetwork } from '../test/memoryBus';
import { seeded } from '../test/random';
import { BASE, MAX_LENGTH, Peer } from './peer';
import { Room } from './room';

const start = (text: string) => new TextDoc(BASE).replace(0, 0, text);
function two(text: string, online = true) {
  const { openBus, flush } = memoryNetwork();
  const make = (name: string) => new Peer({ name, openBus, docId: 'doc', owner: true, online, ops: start(text) });
  const [ada, ben] = [make('Ada'), make('Ben')];
  flush();
  /** Replaces the first match, the way typing over a selection does. */
  const change = (peer: Peer, find: string, put: string) => {
    const at = peer.doc.text.indexOf(find);
    peer.type(peer.doc.text.replace(find, put), at + put.length);
  };
  return { ada, ben, flush, openBus, change };
}

describe('Peer', () => {
  it('sends each edit to the other copy', () => {
    const { ada, ben, flush, change } = two('Hi there');
    change(ada, 'there', 'Ben');
    flush();
    expect(ben.doc.text).toBe('Hi Ben');
    expect(ben.getView().carets).toMatchObject([{ who: 'Ada', at: 6 }]);
  });

  it('merges after working offline and reports each merge once', () => {
    const { ada, ben, flush, change } = two('Meet on Friday.');
    ada.setOnline(false);
    ben.setOnline(false);
    change(ada, 'Friday', 'Thursday');
    change(ben, 'Friday', 'Saturday');
    expect(ada.getView().unsent).toBe(14);
    ada.setOnline(true);
    ben.setOnline(true);
    flush();
    expect(ada.doc.text).toBe(ben.doc.text);
    expect(ada.doc.text).toMatch(/^Meet on (ThursdaySaturday|SaturdayThursday)\.$/);

    const keys = new Set([ada, ben].flatMap((peer) => peer.getView().reports.map((report) => report.key)));
    expect(keys.size).toBe(1);
    const reporter = ada.getView().reports.length ? ada : ben;
    const [report] = reporter.getView().reports;
    expect(report!.shares).toEqual([{ who: 'Ada', added: 8, removed: 6 }, { who: 'Ben', added: 8, removed: 6 }]);
    expect(report!.spots).toHaveLength(1);
    expect(report!.spots[0]!.kind).toBe('both');
    expect(reporter.viewSpot(report!.key, 0)).toMatchObject({ open: true, before: 'Meet on ', after: '.' });

    reporter.settle(report!.key, 0, 'Ada');
    flush();
    expect(ben.doc.text).toBe('Meet on Thursday.');
    expect(ada.doc.text).toBe('Meet on Thursday.');
    expect(reporter.viewSpot(report!.key, 0)!.open).toBe(false);
  });

  it('points out words written inside a sentence that the other deleted', () => {
    const { ada, ben, flush, change } = two('Keep. Dinner at the place. End.', false);
    change(ada, 'the ', 'the family ');
    change(ben, 'Dinner at the place. ', '');
    ada.setOnline(true);
    flush();
    ben.setOnline(true);
    flush();
    const [report] = ben.getView().reports;
    expect(report!.spots).toMatchObject([{ kind: 'cut', by: 'Ben', pieces: [{ who: 'Ada' }] }]);
    expect(ada.doc.text).toBe('Keep. family End.');
  });

  it('does not report changes in different places', () => {
    const { ada, ben, flush, change } = two('one two three', false);
    change(ada, 'one', '1');
    change(ben, 'three', '3');
    ada.setOnline(true);
    ben.setOnline(true);
    flush();
    expect([ada, ben].flatMap((peer) => peer.getView().reports)[0]!.spots).toEqual([]);
  });

  it('brings a guest window to the same document', () => {
    const { ada, flush, openBus, change } = two('Shared text');
    const guest = new Peer({ name: 'Cem', openBus, docId: null, owner: false });
    expect(guest.getView().ready).toBe(false);
    flush();
    expect(guest.doc.text).toBe('Shared text');
    change(guest, 'text', 'plan');
    flush();
    expect(ada.doc.text).toBe('Shared plan');
  });

  it('ends equal after random typing, pauses and lost connections', () => {
    for (let seed = 0; seed < 60; seed++) {
      const { int, next } = seeded(seed);
      const { ada, ben, flush, openBus } = two('The quick brown fox');
      const all = [ada, ben, new Peer({ name: 'Cem', openBus, docId: 'doc', owner: false })];
      for (let i = 0; i < 80; i++) {
        const peer = all[int(3)]!;
        const roll = next();
        if (roll < 0.15) peer.setOnline(!peer.online);
        else if (roll < 0.25) peer.undo();
        else if (roll < 0.5) flush();
        else {
          const { text } = peer.doc;
          const at = int(text.length + 1);
          peer.type(text.slice(0, at) + 'no' + text.slice(at + int(4)), at + 2);
        }
      }
      all.forEach((peer) => peer.setOnline(true));
      flush();
      expect(new Set(all.map((peer) => peer.doc.text)).size).toBe(1);
    }
  });

  it('waits with incoming changes while a character is being composed', () => {
    const { ada, ben, flush, change } = two('abc');
    ada.hold(true);
    change(ben, 'abc', 'abcd');
    flush();
    expect(ada.doc.text).toBe('abc');
    ada.hold(false);
    expect(ada.doc.text).toBe('abcd');
  });

  it('refuses a text that is too long', () => {
    const { ada } = two('abc');
    expect(ada.type('x'.repeat(MAX_LENGTH + 1), 0)).toBe(false);
    expect(ada.doc.text).toBe('abc');
  });
});

describe('Room', () => {
  it('opens with an example that has something to check', () => {
    const { openBus, flush } = memoryNetwork();
    const room = new Room(openBus, null);
    const [ada, ben] = room.getView().peers;
    expect(room.gap().every((count) => count > 0)).toBe(true);
    ada.setOnline(true);
    ben.setOnline(true);
    flush();
    expect(room.gap()).toEqual([0, 0]);
    const spots = [ada, ben].flatMap((peer) => peer.getView().reports)[0]!.spots;
    expect(spots.map((spot) => spot.kind)).toEqual(['both', 'cut']);
  });

  it('keeps text, connection and offline changes after a reload', () => {
    const { openBus } = memoryNetwork();
    const first = new Room(openBus, localStorage);
    first.start('empty');
    const [ada] = first.getView().peers;
    ada.setOnline(false);
    ada.type('note', 4);
    first.close();
    const [again, ben] = new Room(openBus, localStorage).getView().peers;
    expect(again.doc.text).toBe('note');
    expect(again.getView()).toMatchObject({ online: false, unsent: 4 });
    expect(again.doc.site).not.toBe(ada.doc.site);
    expect(ben.doc.text).toBe('');
  });

  it('falls back to the example when the saved data is damaged', () => {
    const { openBus } = memoryNetwork();
    for (const bad of ['{', '{"version":1,"docId":"x","panes":[{"ops":[["i","A",5,null,"r","x"]]},{"ops":[]}]}']) {
      localStorage.setItem('meanwhile:document', bad);
      expect(new Room(openBus, localStorage).getView().peers[0].doc.text).toContain('Cappadocia');
    }
  });

  it('brings the old document back, also for guests', () => {
    const { openBus, flush } = memoryNetwork();
    const room = new Room(openBus, null);
    const guest = new Peer({ name: 'Cem', openBus, docId: null, owner: false });
    room.getView().peers[0].setOnline(true);
    flush();
    expect(guest.doc.text).toContain('Thursday');
    room.start('empty');
    flush();
    expect(guest.doc.text).toBe('');
    room.restore();
    flush();
    expect(guest.doc.text).toContain('Thursday');
  });
});
