import { planOf, Roster, slotsOf } from './model';
import { clock, DAY, isoDay, WEEKDAYS } from './time';

const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 80;
const within = (v: unknown, low: number, high: number): v is number =>
  typeof v === 'number' && v >= low && v <= high;

/** Saved data back into a roster, or `null` when it is not one. */
export function readRoster(raw: string | null): Roster | null {
  try {
    const r: unknown = JSON.parse(raw ?? 'null');
    if (!record(r) || !text(r['name']) || !record(r['rules']) || !record(r['weeks'])) return null;
    const { skills, people, shifts, rules, weeks } = r as Record<string, unknown> & {
      rules: Record<string, unknown>;
      weeks: Record<string, unknown>;
    };
    const ok =
      Array.isArray(skills) &&
      skills.every(text) &&
      within(rules['rest'], 0, 24) &&
      within(rules['run'], 1, 14) &&
      Array.isArray(people) &&
      people.every(
        (p) =>
          record(p) &&
          text(p['id']) &&
          text(p['name']) &&
          Array.isArray(p['skills']) &&
          p['skills'].every(text) &&
          within(p['target'], 0, 168) &&
          within(p['max'], 0, 168) &&
          record(p['days']),
      ) &&
      Array.isArray(shifts) &&
      shifts.every(
        (s) =>
          record(s) &&
          text(s['id']) &&
          text(s['name']) &&
          within(s['start'], 0, DAY - 1) &&
          within(s['end'], (s['start'] as number) + 1, (s['start'] as number) + DAY) &&
          Array.isArray(s['needs']) &&
          s['needs'].every(
            (n) =>
              record(n) &&
              text(n['skill']) &&
              Array.isArray(n['count']) &&
              n['count'].length === 7 &&
              n['count'].every((c) => within(c, 0, 20)),
          ),
      ) &&
      Object.values(weeks).every(
        (w) => record(w) && record(w['assign']) && Array.isArray(w['locked']),
      );
    return ok ? (r as unknown as Roster) : null;
  } catch {
    return null;
  }
}

const cell = (s: string) => {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** One row per person, one column per day. */
export function toCsv(roster: Roster, start: number): string {
  const slots = slotsOf(roster.shifts, start);
  const { assign } = planOf(roster, start, slots);
  const days = WEEKDAYS.map((_, i) => start + i);
  const line = (name: string, hit: (id: string) => boolean) => [
    name,
    ...days.map((d) =>
      slots
        .filter((s) => s.day === d && hit(s.id))
        .map((s) => `${s.name} ${clock(s.start)}-${clock(s.end)} ${s.skill}`)
        .join('; '),
    ),
  ];
  return [
    ['', ...days.map((d, i) => `${WEEKDAYS[i]} ${isoDay(d)}`)],
    ...roster.people.map((p) => line(p.name, (id) => assign[id] === p.id)),
    line('Open', (id) => !assign[id]),
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
}

export const emptyRoster = (r: Roster): Roster => ({
  ...r,
  name: 'My team',
  people: [],
  weeks: {},
});
