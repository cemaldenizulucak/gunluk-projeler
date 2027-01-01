import { Assign, Person, problemOf, Roster, Shift, Wish } from './model';
import { optimise } from './optimise';

const person = (
  name: string,
  skills: string,
  target: number,
  max: number,
  days: Record<number, Wish> = {},
): Person => ({ id: name.toLowerCase(), name, skills: skills.split(','), target, max, days });

const every = (n: number) => Array<number>(7).fill(n);

/** An invented animal clinic that never closes. */
export function sampleRoster(start: number): Roster {
  const on = (days: Record<number, Wish>) =>
    Object.fromEntries(Object.entries(days).map(([d, w]) => [start + Number(d), w]));
  const shifts: Shift[] = [
    {
      id: 'early',
      name: 'Early',
      start: 420,
      end: 900,
      needs: [
        { skill: 'Vet', count: every(1) },
        { skill: 'Nurse', count: [2, 2, 2, 2, 2, 1, 1] },
        { skill: 'Desk', count: [1, 1, 1, 1, 1, 1, 0] },
      ],
    },
    {
      id: 'late',
      name: 'Late',
      start: 840,
      end: 1320,
      needs: [
        { skill: 'Vet', count: every(1) },
        { skill: 'Nurse', count: every(1) },
        { skill: 'Desk', count: [1, 1, 1, 1, 1, 0, 0] },
      ],
    },
    {
      id: 'night',
      name: 'Night',
      start: 1320,
      end: 1860,
      needs: [
        { skill: 'Vet', count: every(1) },
        { skill: 'Nurse', count: every(1) },
      ],
    },
  ];
  const roster: Roster = {
    name: 'Larkfield Animal Clinic',
    skills: ['Vet', 'Nurse', 'Desk'],
    people: [
      person('Amara', 'Vet', 36, 42, on({ 1: 'off', 5: 'rather' })),
      person('Bruno', 'Vet', 36, 42, on({ 2: 'off' })),
      person('Celeste', 'Vet', 36, 42, on({ 3: 'off', 6: 'rather' })),
      person('Dario', 'Vet', 36, 42, on({ 2: 'off' })),
      person('Elif', 'Vet', 36, 42, on({ 0: 'off', 1: 'off' })),
      person('Farah', 'Nurse', 36, 42, on({ 3: 'rather' })),
      person('Gus', 'Nurse', 36, 42, on({ 5: 'off', 6: 'off' })),
      person('Hana', 'Nurse', 36, 42, on({ 3: 'off' })),
      person('Ivo', 'Nurse', 24, 32, on({ 1: 'off', 2: 'off' })),
      person('Jonna', 'Nurse', 32, 36, on({ 4: 'off' })),
      person('Kofi', 'Nurse,Desk', 36, 42, on({ 4: 'rather' })),
      person('Lior', 'Desk', 32, 40, on({ 3: 'off' })),
      person('Mina', 'Desk', 32, 40, on({ 6: 'off' })),
    ],
    shifts,
    rules: { rest: 11, run: 5 },
    weeks: {},
  };
  // Three earlier weeks, so that nights and weekends have a history to balance.
  for (const w of [start - 21, start - 14, start - 7]) {
    const assign: Assign = optimise(problemOf(roster, w), { steps: 6000, heat: 20, seed: w });
    roster.weeks = { ...roster.weeks, [w]: { assign, locked: [] } };
  }
  return roster;
}
