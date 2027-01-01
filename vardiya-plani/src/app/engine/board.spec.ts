import { Board } from './board';
import { planOf, problemOf, slotsOf } from './model';
import { person, roster, shift, WEEK } from './testing';

const every = (n: number) => Array<number>(7).fill(n);
const shifts = [
  shift('Early', 7, 15, every(1)),
  shift('Late', 14, 22, every(1)),
  shift('Night', 22, 31, every(1)),
];
const at = (day: number, name: string) => `${WEEK + day}/${name}/A/0`;
const kinds = (r: Parameters<typeof problemOf>[0], held: string[], wanted: string) => {
  const problem = problemOf(r, WEEK);
  const board = new Board(problem, Object.fromEntries(held.map((id) => [id, 'ann'])));
  const s = problem.slots.findIndex((x) => x.id === wanted);
  const blocks = board.blocks(0, s);
  expect(board.can(0, s)).toBe(blocks.length === 0);
  return blocks.map((b) => b.kind);
};

describe('rules', () => {
  const r = roster({ shifts });
  it('asks for rest before and after a shift', () => {
    expect(kinds(r, [at(0, 'late')], at(1, 'early'))).toEqual(['rest']);
    expect(kinds(r, [at(1, 'early')], at(0, 'late'))).toEqual(['rest']);
    expect(kinds(r, [at(0, 'late')], at(1, 'late'))).toEqual([]);
    expect(kinds(r, [at(0, 'night')], at(1, 'night'))).toEqual([]);
  });
  it('allows one shift a day and only for trained people', () => {
    expect(kinds(r, [at(0, 'early')], at(0, 'night'))).toContain('day');
    const other = roster({ shifts, people: [person('Ann', { skills: ['B'] })] });
    expect(kinds(other, [], at(0, 'early'))).toEqual(['skill']);
  });
  it('treats the morning after a night shift as part of that day', () => {
    const away = roster({ shifts, people: [person('Ann', { days: { [WEEK + 2]: 'off' } })] });
    expect(kinds(away, [], at(1, 'late'))).toEqual([]);
    expect(kinds(away, [], at(1, 'night'))).toEqual(['off']);
    expect(kinds(away, [], at(2, 'early'))).toEqual(['off']);
  });
  it('counts hours and days in a row', () => {
    const days = [0, 1, 2, 3, 4].map((d) => at(d, 'early'));
    expect(kinds(r, days, at(5, 'early'))).toEqual(['run']);
    expect(kinds(r, days, at(6, 'early'))).toEqual([]);
    const part = roster({ shifts, people: [person('Ann', { max: 40 })] });
    expect(kinds(part, days, at(6, 'early'))).toEqual(['hours']);
  });
  it('looks at the week before and the week after', () => {
    const weeks = {
      [WEEK - 7]: { assign: { [at(-1, 'night')]: 'ann' }, locked: [] },
      [WEEK + 7]: { assign: { [at(7, 'early')]: 'ann' }, locked: [] },
    };
    const near = roster({ shifts, weeks });
    expect(kinds(near, [], at(0, 'early'))).toEqual(['rest']);
    expect(kinds(near, [], at(6, 'late'))).toEqual(['rest']);
    expect(problemOf(near, WEEK).past['ann']).toEqual({ nights: 1, weekends: 1 });
  });
  it('drops saved shifts that no longer exist', () => {
    const gone = {
      assign: { [at(0, 'early')]: 'ann', [at(0, 'late')]: 'zoe', nope: 'ann' },
      locked: ['nope'],
    };
    const saved = roster({ shifts, weeks: { [WEEK]: gone } });
    expect(planOf(saved, WEEK)).toEqual({ assign: { [at(0, 'early')]: 'ann' }, locked: [] });
    expect(slotsOf(shifts, WEEK)).toHaveLength(21);
  });
});
