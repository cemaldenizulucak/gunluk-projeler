import { DAY } from './time';

/** `off` is a rule, `rather` is a wish the planner follows when it can. */
export type Wish = 'off' | 'rather';
export interface Person {
  id: string;
  name: string;
  skills: string[];
  /** Hours a week: what the contract says, and what may never be passed. */
  target: number;
  max: number;
  days: Record<number, Wish>;
}
export interface Need {
  skill: string;
  /** How many people, Monday to Sunday. */
  count: number[];
}
export interface Shift {
  id: string;
  name: string;
  /** Minutes after midnight. A shift that ends past midnight has `end` above 1440. */
  start: number;
  end: number;
  needs: Need[];
}
export interface Rules {
  /** Hours between two shifts. */
  rest: number;
  /** Working days in a row. */
  run: number;
}
export type Assign = Record<string, string>;
export interface Week {
  assign: Assign;
  /** Slots the planner must leave alone. */
  locked: string[];
}
export interface Roster {
  name: string;
  skills: string[];
  people: Person[];
  shifts: Shift[];
  rules: Rules;
  weeks: Record<number, Week>;
}

/** One place to fill: one person, one skill, one shift, one day. */
export interface Slot {
  id: string;
  /** Slots that are the same in every way share a group. */
  group: string;
  day: number;
  shift: string;
  name: string;
  skill: string;
  /** Minutes since 1970. */
  start: number;
  end: number;
  night: boolean;
  weekend: boolean;
}
export interface Span {
  day: number;
  start: number;
  end: number;
  name: string;
}
export interface History {
  nights: number;
  weekends: number;
}
/** Everything the planner needs for one week. Plain data, so it can be sent to a worker. */
export interface Problem {
  start: number;
  slots: Slot[];
  people: Person[];
  rules: Rules;
  /** Kept as they are, even where they break a rule. */
  locked: Assign;
  /** Shifts in the week before and the week after, by person. */
  outside: Record<string, Span[]>;
  past: Record<string, History>;
}

export const HISTORY_WEEKS = 3;

/** The days a shift touches: a night shift also takes the morning after. */
export const daysOf = (s: Slot) => (s.end > (s.day + 1) * DAY ? [s.day, s.day + 1] : [s.day]);
export const isAway = (p: Person, s: Slot) => daysOf(s).some((d) => p.days[d] === 'off');

/** At least three hours between midnight and five. */
const isNight = (s: Shift) =>
  [0, DAY].some((m) => Math.min(s.end, m + 300) - Math.max(s.start, m) >= 180);

export function slotsOf(shifts: Shift[], start: number): Slot[] {
  const slots: Slot[] = [];
  for (let i = 0; i < 7; i++) {
    const day = start + i;
    for (const shift of shifts) {
      const seen = new Map<string, number>();
      for (const need of shift.needs) {
        for (let n = 0; n < (need.count[i] ?? 0); n++) {
          const group = `${day}/${shift.id}/${need.skill}`;
          const index = seen.get(group) ?? 0;
          seen.set(group, index + 1);
          slots.push({
            id: `${group}/${index}`,
            group,
            day,
            shift: shift.id,
            name: shift.name,
            skill: need.skill,
            start: day * DAY + shift.start,
            end: day * DAY + shift.end,
            night: isNight(shift),
            weekend: i > 4,
          });
        }
      }
    }
  }
  return slots.sort((a, b) => a.start - b.start);
}

/** The saved plan of a week without slots or people that no longer exist. */
export function planOf(roster: Roster, start: number, slots = slotsOf(roster.shifts, start)) {
  const week = roster.weeks[start];
  const people = new Set(roster.people.map((p) => p.id));
  const assign: Assign = {};
  if (week)
    for (const s of slots) if (people.has(week.assign[s.id])) assign[s.id] = week.assign[s.id];
  return { assign, locked: (week?.locked ?? []).filter((id) => assign[id]) };
}

export function problemOf(roster: Roster, start: number): Problem {
  const slots = slotsOf(roster.shifts, start);
  const plan = planOf(roster, start, slots);
  const outside: Problem['outside'] = {};
  for (const w of [start - 7, start + 7]) {
    const near = slotsOf(roster.shifts, w);
    const { assign } = planOf(roster, w, near);
    for (const { id, day, start, end, name } of near)
      if (assign[id]) (outside[assign[id]] ??= []).push({ day, start, end, name });
  }
  const past: Problem['past'] = {};
  for (let i = 1; i <= HISTORY_WEEKS; i++) {
    const w = start - 7 * i;
    const near = slotsOf(roster.shifts, w);
    const { assign } = planOf(roster, w, near);
    for (const s of near) {
      if (!assign[s.id]) continue;
      const h = (past[assign[s.id]] ??= { nights: 0, weekends: 0 });
      if (s.night) h.nights++;
      if (s.weekend) h.weekends++;
    }
  }
  return {
    start,
    slots,
    people: roster.people,
    rules: roster.rules,
    locked: Object.fromEntries(plan.locked.map((id) => [id, plan.assign[id]])),
    outside,
    past,
  };
}
