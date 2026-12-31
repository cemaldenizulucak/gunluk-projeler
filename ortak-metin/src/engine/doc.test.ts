import { pack, unpack } from './codec';
import { TextDoc, type Op } from './doc';
import { findEdit } from './edit';
import { UndoStack } from './undo';
import { seeded } from '../test/random';

const sync = (...docs: TextDoc[]) => {
  for (const to of docs) for (const from of docs) if (to !== from) to.receive(from.opsNotIn(to.seen()));
};
const pair = (text: string) => {
  const base = new TextDoc('base');
  base.replace(0, 0, text);
  const a = new TextDoc('Ada-1');
  const b = new TextDoc('Ben-1');
  a.receive(base.log);
  b.receive(base.log);
  return [a, b] as const;
};

describe('TextDoc', () => {
  it('edits like a normal text', () => {
    const doc = new TextDoc('Ada-1');
    doc.replace(0, 0, 'hello world');
    doc.replace(0, 5, 'goodbye');
    doc.replace(7, 7, ',');
    expect(doc.text).toBe('goodbye, world');
  });

  it('keeps both changes made apart', () => {
    const [a, b] = pair('one two three');
    a.replace(0, 3, 'ONE');
    b.replace(13, 13, ' four');
    sync(a, b);
    expect(a.text).toBe('ONE two three four');
    expect(b.text).toBe(a.text);
  });

  it('never mixes the letters of words typed at the same spot', () => {
    for (const backwards of [false, true]) {
      const [a, b] = pair('[]');
      const type = (doc: TextDoc, word: string) =>
        [...(backwards ? [...word].reverse() : word)].forEach((ch, i) => doc.replace(backwards ? 1 : 1 + i, backwards ? 1 : 1 + i, ch));
      type(a, 'apple');
      type(b, 'berry');
      sync(a, b);
      expect(['[appleberry]', '[berryapple]']).toContain(a.text);
      expect(b.text).toBe(a.text);
    }
  });

  it('matches a plain string for 2,000 random edits', () => {
    const { int } = seeded(7);
    const doc = new TextDoc('Ada-1');
    let plain = '';
    for (let i = 0; i < 2000; i++) {
      const from = int(plain.length + 1);
      const to = Math.min(plain.length, from + int(4));
      const text = 'abcdefgh'.slice(0, int(6));
      doc.replace(from, to, text);
      plain = plain.slice(0, from) + text + plain.slice(to);
      expect(doc.text).toBe(plain);
    }
  });

  it('ends with the same text for three people in 300 random sessions', () => {
    for (let seed = 0; seed < 300; seed++) {
      const { int, next } = seeded(seed);
      const docs = ['Ada-1', 'Ben-1', 'Cem-1'].map((site) => new TextDoc(site));
      for (let i = 0; i < 40; i++) {
        const doc = docs[int(3)]!;
        const from = int(doc.text.length + 1);
        doc.replace(from, Math.min(doc.text.length, from + int(4)), 'xyzw'.slice(int(4)));
        if (next() < 0.2) {
          const other = docs[int(3)]!;
          // Shuffled and with repeats, as a bad network would deliver it.
          const ops = doc.opsNotIn(other.seen());
          const shuffled = [...ops, ...ops].map((op) => ({ op, at: next() })).sort((p, q) => p.at - q.at).map(({ op }) => op);
          other.receive(shuffled);
          expect(other.waitingCount).toBe(0);
        }
      }
      sync(...docs);
      sync(...docs);
      expect(new Set(docs.map((doc) => doc.text)).size).toBe(1);
      expect(docs[0]!.countNotIn(docs[1]!.seen())).toBe(0);
    }
  });

  it('keeps operations back until what they build on has arrived', () => {
    const a = new TextDoc('Ada-1');
    const [first, second] = a.replace(0, 0, 'ab') as [Op, Op];
    const b = new TextDoc('Ben-1');
    expect(b.receive([second])).toEqual([]);
    expect(b.waitingCount).toBe(1);
    expect(b.receive([first])).toHaveLength(2);
    expect(b.text).toBe('ab');
  });
});

describe('packing', () => {
  it('gives back the same operations and makes typing small', () => {
    const { int } = seeded(3);
    const doc = new TextDoc('Ada-1');
    for (let i = 0; i < 300; i++) {
      const from = int(doc.text.length + 1);
      doc.replace(from, Math.min(doc.text.length, from + int(5)), 'a😀bc'.slice(0, [0, 1, 3, 5][int(4)]));
    }
    expect(unpack(pack(doc.log))).toEqual(doc.log);

    const typed = new TextDoc('Ada-1');
    for (const ch of 'A whole sentence.') typed.replace(typed.text.length, typed.text.length, ch);
    for (let i = 0; i < 9; i++) typed.replace(typed.text.length - 1, typed.text.length, '');
    expect(pack(typed.log)).toHaveLength(2);
  });
});

describe('findEdit', () => {
  it('uses the caret when the letters alone are ambiguous', () => {
    expect(findEdit('aaa', 'aaaa', 2)).toEqual({ from: 1, to: 1, text: 'a' });
    expect(findEdit('on Friday.', 'on Saturday.', 11)).toEqual({ from: 3, to: 9, text: 'Saturday' });
  });
  it('finds deletions and reports no change', () => {
    expect(findEdit('abc', 'ac', 1)).toEqual({ from: 1, to: 2, text: '' });
    expect(findEdit('abc', 'abc', 0)).toBeNull();
  });
  it('replaces an emoji as a whole', () => {
    expect(findEdit('a😀b', 'a😁b', 3)).toEqual({ from: 1, to: 3, text: '😁' });
  });
  it('always leads to the new text, wherever the caret is', () => {
    const { int } = seeded(11);
    const word = () => Array.from({ length: int(7) }, () => 'ab'[int(2)]).join('');
    for (let i = 0; i < 3000; i++) {
      const [old, next] = [word(), word()];
      const edit = findEdit(old, next, int(next.length + 1));
      expect(edit ? old.slice(0, edit.from) + edit.text + old.slice(edit.to) : old).toBe(next);
    }
  });
});

describe('UndoStack', () => {
  const setup = () => {
    const [a, b] = pair('red green blue');
    return { a, b, undo: new UndoStack(a) };
  };

  it('takes back only my own changes', () => {
    const { a, b, undo } = setup();
    undo.record(a.replace(4, 9, 'yellow'), 0);
    b.replace(0, 3, 'RED');
    sync(a, b);
    undo.undo();
    expect(a.text).toBe('RED green blue');
    undo.redo();
    expect(a.text).toBe('RED yellow blue');
  });

  it('joins fast typing into one step', () => {
    const { a, undo } = setup();
    [...'abc'].forEach((ch, i) => undo.record(a.replace(i, i, ch), i * 100));
    undo.record(a.replace(3, 3, 'd'), 5000);
    undo.undo();
    expect(a.text).toBe('abcred green blue');
    undo.undo();
    expect(a.text).toBe('red green blue');
    expect(undo.canUndo).toBe(false);
  });

  it('does not bring back what someone else deleted too', () => {
    const { a, b, undo } = setup();
    undo.record(a.replace(0, 4, ''), 0);
    b.replace(0, 4, '');
    sync(a, b);
    expect(undo.undo()).toBeNull();
    expect(a.text).toBe('green blue');
  });

  it('walks back to the start and forward again after random edits', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { int } = seeded(seed);
      const doc = new TextDoc('Ada-1');
      const undo = new UndoStack(doc);
      const states = [''];
      for (let i = 0; i < 25; i++) {
        const from = int(doc.text.length + 1);
        const ops = doc.replace(from, Math.min(doc.text.length, from + int(4)), 'pqr'.slice(int(4)));
        if (!ops.length) continue;
        undo.record(ops, i * 10_000);
        states.push(doc.text);
      }
      for (const state of states.slice(0, -1).reverse()) {
        undo.undo();
        expect(doc.text).toBe(state);
      }
      for (const state of states.slice(1)) {
        undo.redo();
        expect(doc.text).toBe(state);
      }
    }
  });
});
