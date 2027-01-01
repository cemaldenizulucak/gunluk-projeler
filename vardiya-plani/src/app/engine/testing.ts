import { Person, Problem, problemOf, Roster, Shift, Wish } from './model';
import { random } from './optimise';
import { monday } from './time';

/** Monday 4 January 2027. */
export const WEEK = monday(Date.UTC(2027, 0, 4) / 86_400_000);

export const person = (name: string, change: Partial<Person> = {}): Person => ({
  id: name.toLowerCase(),
  name,
  skills: ['A'],
  target: 36,
  max: 48,
  days: {},
  ...change,
});
export const shift = (
  name: string,
  from: number,
  to: number,
  count: number[],
  skill = 'A',
): Shift => ({
  id: name.toLowerCase(),
  name,
  start: from * 60,
  end: to * 60,
  needs: [{ skill, count }],
});
export const roster = (change: Partial<Roster> = {}): Roster => ({
  name: 'Test',
  skills: ['A', 'B'],
  people: [person('Ann'), person('Ben')],
  shifts: [shift('Early', 7, 15, [1, 0, 0, 0, 0, 0, 0])],
  rules: { rest: 11, run: 5 },
  weeks: {},
  ...change,
});

/** A small random week, small enough to try every plan. */
export function smallProblem(seed: number): Problem {
  const rand = random(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const count = () => Array.from({ length: 7 }, (_, d) => (d < 3 ? pick(2) : 0));
  const people = ['Ann', 'Ben', 'Cem'].map((name) => {
    const days: Record<number, Wish> = {};
    for (let d = 0; d < 4; d++) if (rand() < 0.2) days[WEEK + d] = 'off';
    return person(name, {
      skills: [['A'], ['B'], ['A', 'B']][pick(3)],
      max: [16, 24, 48][pick(3)],
      days,
    });
  });
  return problemOf(
    roster({
      people,
      rules: { rest: 11, run: 1 + pick(3) },
      shifts: [
        shift('Early', 7, 15, count()),
        shift('Late', 14, 22, count(), 'B'),
        shift('Night', 22, 31, count(), rand() < 0.5 ? 'A' : 'B'),
      ],
    }),
    WEEK,
  );
}
