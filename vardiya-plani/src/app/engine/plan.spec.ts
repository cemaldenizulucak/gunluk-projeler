import { Board } from './board';
import { Assign, Problem, problemOf, Roster } from './model';
import { optimise } from './optimise';
import { fixPerson, plan } from './plan';
import { fill } from './prove';
import { sampleRoster } from './sample';
import { person, roster, shift, smallProblem, WEEK } from './testing';

/** Tries every plan. Slow and simple, so that it can judge the clever search. */
function fewestOpen(problem: Problem): number {
  const board = new Board(problem);
  const go = (s: number, open: number, best: number): number => {
    if (open >= best) return best;
    if (s === problem.slots.length) return open;
    for (let p = 0; p < problem.people.length; p++) {
      if (!board.can(p, s)) continue;
      board.put(p, s);
      best = go(s + 1, open, best);
      board.take(s);
    }
    return go(s + 1, open + 1, best);
  };
  return go(0, 0, Infinity);
}
const all = (p: Problem) => p.slots.map((_, i) => i);
const openIn = (p: Problem, a: Assign) => new Board(p, a).open.length;

describe('the planner', () => {
  it('agrees with trying every plan on 250 random weeks', () => {
    let withOpen = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const problem = smallProblem(seed);
      const truth = fewestOpen(problem);
      const result = plan({ problem, current: {}, mode: 'fresh', steps: 1500 });
      expect(result.open, `seed ${seed}`).toBe(truth);
      expect(result.atLeast, `seed ${seed}`).toBe(truth);
      expect(new Board(problem, result.assign).broken().size).toBe(0);
      expect(openIn(problem, result.assign)).toBe(result.open);
      if (truth) {
        withOpen++;
        expect(result.cores.length).toBeGreaterThan(0);
      }
      for (const core of result.cores) {
        const set = core.slots.map((id) => problem.slots.findIndex((s) => s.id === id));
        // Impossible as a whole, possible without any one of them.
        expect(fewestOpen({ ...problem, slots: set.map((i) => problem.slots[i]) })).toBeGreaterThan(
          0,
        );
        for (const s of set)
          expect(
            fewestOpen({
              ...problem,
              slots: set.filter((t) => t !== s).map((i) => problem.slots[i]),
            }),
          ).toBe(0);
      }
      for (const fix of result.fixes) {
        const fixed = { ...problem, people: problem.people.map((p) => fixPerson(p, fix)) };
        expect(fewestOpen(fixed)).toBeLessThan(truth);
      }
    }
    expect(withOpen).toBeGreaterThan(50);
  });

  it('proves a shortage of hours without trying every order', () => {
    // 14 shifts, three people with room for four each.
    const people = ['Ann', 'Ben', 'Cem'].map((n) => person(n, { max: 32 }));
    const problem = problemOf(
      roster({ people, shifts: [shift('Early', 7, 15, Array(7).fill(2))] }),
      WEEK,
    );
    expect(fill(problem, all(problem), { open: 1, nodes: 50 }).found).toBe('no');
    expect(fill(problem, all(problem), { open: 2 }).found).toBe('yes');
  });

  it('says so when it has to give up', () => {
    const problem = problemOf(sampleRoster(WEEK), WEEK);
    expect(fill(problem, all(problem), { open: 1, nodes: 3 }).found).toBe('unknown');
  });

  it('keeps locked shifts, even against a rule', () => {
    const id = `${WEEK}/early/A/0`;
    const away = person('Ann', { days: { [WEEK]: 'off' } });
    const weeks = { [WEEK]: { assign: { [id]: 'ann' }, locked: [id] } };
    const problem = problemOf(roster({ people: [away, person('Ben')], weeks }), WEEK);
    expect(plan({ problem, current: {}, mode: 'fresh' }).assign).toEqual({ [id]: 'ann' });
  });

  it('shares nights between people with the same contract', () => {
    const people = ['Ann', 'Ben', 'Cem', 'Dee'].map((n) => person(n));
    const problem = problemOf(
      roster({
        people,
        shifts: [shift('Late', 14, 22, Array(7).fill(1)), shift('Night', 22, 31, Array(7).fill(1))],
      }),
      WEEK,
    );
    const { assign, open } = plan({ problem, current: {}, mode: 'fresh' });
    expect(open).toBe(0);
    const nights = people.map(
      (p) => problem.slots.filter((s) => s.night && assign[s.id] === p.id).length,
    );
    expect(Math.max(...nights) - Math.min(...nights)).toBeLessThanOrEqual(1);
  });

  it('gives the same plan for the same week', () => {
    const problem = problemOf(sampleRoster(WEEK), WEEK);
    expect(optimise(problem, { steps: 4000 })).toEqual(optimise(problem, { steps: 4000 }));
  });
});

describe('the example clinic', () => {
  const sample = sampleRoster(WEEK);
  const problem = problemOf(sample, WEEK);
  const first = plan({ problem, current: {}, mode: 'fresh' });

  it('has one shift that cannot be filled, and five ways out', () => {
    expect(first).toMatchObject({ open: 1, atLeast: 1 });
    expect(first.cores).toHaveLength(1);
    expect(first.cores[0].slots).toHaveLength(4);
    expect(first.fixes).toHaveLength(5);
  });

  it('repairs a sick day with few changes', () => {
    const hana = sample.people.find((p) => p.name === 'Hana')!;
    const lost = problem.slots.find((s) => s.day === WEEK + 5 && first.assign[s.id] === hana.id)!;
    const sick: Roster = {
      ...sample,
      people: sample.people.map((p) =>
        p === hana ? { ...p, days: { ...p.days, [lost.day]: 'off' } } : p,
      ),
    };
    const after = problemOf(sick, WEEK);
    const changed = (a: Assign) =>
      problem.slots.filter((s) => a[s.id] !== first.assign[s.id]).length;
    const repaired = plan({ problem: after, current: first.assign, mode: 'repair' });
    expect(repaired.open).toBe(1);
    expect(new Board(after, repaired.assign).broken().size).toBe(0);
    expect(changed(repaired.assign)).toBeLessThanOrEqual(6);
    expect(changed(plan({ problem: after, current: {}, mode: 'fresh' }).assign)).toBeGreaterThan(
      15,
    );
  });

  it('only explains when asked to, and leaves the plan alone', () => {
    const result = plan({ problem, current: {}, mode: 'explain' });
    expect(result.assign).toEqual({});
    expect(result.atLeast).toBe(1);
  });
});
