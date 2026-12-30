import {
  alignStart,
  expandRule,
  followMove,
  isOccurrence,
  Rule,
  sameRule,
  startThrough,
} from './rule';
import { DAY_MIN, firstOfMonth, MINUTE, monthOf, toInstant, toWall, weekday } from './time';

/** What a person can type for one date. Day and time are wall time in `zone`. */
export interface Fields {
  title: string;
  cal: string;
  allDay: boolean;
  day: number;
  min: number;
  /** Minutes; whole days (n × 1440) for all-day events. */
  len: number;
  zone: string;
  place: string;
  notes: string;
}

/** A series. A single event is a series without a rule. */
export interface CalEvent extends Fields {
  id: string;
  rule: Rule | null;
  /** Dates of the rule that are left out. */
  skip: number[];
  /** Dates of the rule that differ, by their original day. */
  moved: Record<number, Fields>;
}

export type Scope = 'one' | 'later' | 'all';

export interface Occurrence extends Fields {
  /** `eventId@key`; stays the same while the date is dragged around. */
  id: string;
  eventId: string;
  /** The day the rule gives, even if this date was moved elsewhere. */
  key: number;
  start: number;
  end: number;
  /** First and last civil day in the zone on screen. */
  fromDay: number;
  toDay: number;
  startMin: number;
  endMin: number;
  repeats: boolean;
  isMoved: boolean;
}

const FIELD_NAMES: (keyof Fields)[] = [
  'title', 'cal', 'allDay', 'day', 'min', 'len', 'zone', 'place', 'notes',
]; // prettier-ignore

export function fieldsOf(e: Fields): Fields {
  const { title, cal, allDay, day, min, len, zone, place, notes } = e;
  return { title, cal, allDay, day, min, len, zone, place, notes };
}
export const sameFields = (a: Fields, b: Fields) => FIELD_NAMES.every((k) => a[k] === b[k]);

export const single = (id: string, fields: Fields, rule: Rule | null = null): CalEvent => ({
  ...fieldsOf(fields),
  day: rule ? alignStart(rule, fields.day) : fields.day,
  id,
  rule,
  skip: [],
  moved: {},
});

/** The fields of one date: the series' own, or the changed copy. */
export const fieldsAt = (e: CalEvent, key: number): Fields =>
  e.moved[key] ?? { ...fieldsOf(e), day: key };

export function toOccurrence(e: CalEvent, key: number, zone: string): Occurrence {
  const f = fieldsAt(e, key);
  const shared = {
    ...f,
    id: `${e.id}@${key}`,
    eventId: e.id,
    key,
    repeats: !!e.rule,
    isMoved: key in e.moved,
  };
  if (f.allDay) {
    const days = Math.max(1, Math.round(f.len / DAY_MIN));
    const start = toInstant(f.day, 0, zone);
    const end = toInstant(f.day + days, 0, zone);
    return {
      ...shared,
      start,
      end,
      fromDay: f.day,
      toDay: f.day + days - 1,
      startMin: 0,
      endMin: DAY_MIN,
    };
  }
  const start = toInstant(f.day, f.min, f.zone);
  const end = start + f.len * MINUTE;
  const a = toWall(start, zone);
  const b = toWall(end, zone);
  // An event that ends at midnight belongs to the day before, up to 24:00.
  const atMidnight = b.min === 0 && b.day > a.day;
  return {
    ...shared,
    start,
    end,
    fromDay: a.day,
    toDay: atMidnight ? b.day - 1 : b.day,
    startMin: a.min,
    endMin: atMidnight ? DAY_MIN : b.min,
  };
}

/** The dates of a series that touch the days `from` to `to` in `zone`. */
export function occurrences(e: CalEvent, from: number, to: number, zone: string): Occurrence[] {
  // Two days of margin: zones differ by up to 26 hours.
  const reach = Math.ceil(e.len / DAY_MIN) + 2;
  const keys = e.rule
    ? expandRule(e.rule, e.day, from - reach, to + 2).filter(
        (k) => !(k in e.moved) && !e.skip.includes(k),
      )
    : [e.day];
  for (const k of Object.keys(e.moved)) keys.push(Number(k));
  return keys
    .map((k) => toOccurrence(e, k, zone))
    .filter((o) => o.fromDay <= to && o.toDay >= from);
}

export function allOccurrences(
  events: CalEvent[],
  from: number,
  to: number,
  zone: string,
): Occurrence[] {
  return events
    .flatMap((e) => occurrences(e, from, to, zone))
    .sort((a, b) => a.start - b.start || b.end - a.end || (a.id < b.id ? -1 : 1));
}

const withRule = (e: CalEvent, rule: Rule | null, day: number): CalEvent => ({ ...e, rule, day });

function prune(e: CalEvent): CalEvent {
  const { rule } = e;
  if (!rule) return { ...e, skip: [], moved: {} };
  const ok = (k: number) => isOccurrence(rule, e.day, k);
  const skip = [...new Set(e.skip.filter(ok))].sort((a, b) => a - b);
  const moved = Object.fromEntries(
    Object.entries(e.moved).filter(([k]) => ok(Number(k)) && !skip.includes(Number(k))),
  );
  return { ...e, skip, moved };
}

/** True when a series that ends has every one of its dates removed. */
function isGone(e: CalEvent): boolean {
  if (!e.rule || (e.rule.count === null && e.rule.until === null)) return false;
  return expandRule(e.rule, e.day, e.day, Infinity).every((k) => e.skip.includes(k));
}

/** Changes a whole series, as seen from the date `key`. `next` is what the person now wants for that date. */
function editAll(e: CalEvent, key: number, next: Fields, nextRule: Rule | null): CalEvent {
  const seen = fieldsAt(e, key);
  const patch: Partial<Fields> = {};
  for (const k of FIELD_NAMES)
    if (k !== 'day' && seen[k] !== next[k]) Object.assign(patch, { [k]: next[k] });

  // Changed dates follow the series wherever they had not been changed themselves.
  const moved: Record<number, Fields> = {};
  for (const [k, m] of Object.entries(e.moved)) {
    const copy: Fields = { ...m };
    for (const name of Object.keys(patch) as (keyof Fields)[])
      if (Number(k) === key || m[name] === e[name]) Object.assign(copy, { [name]: patch[name] });
    moved[Number(k)] = copy;
  }
  const base: CalEvent = { ...e, ...patch, moved };
  const shift = next.day - seen.day;

  if (!nextRule) return single(e.id, next);
  if (!e.rule) return single(e.id, next, nextRule);

  if (!sameRule(e.rule, nextRule)) {
    const through = alignStart(nextRule, key + shift);
    return prune(
      withRule(base, nextRule, startThrough(nextRule, through, Math.min(e.day, through))),
    );
  }
  if (!shift) return prune(base);

  // Same rule, other day: the pattern itself moves.
  const to = key + shift;
  const rule: Rule = { ...followMove(e.rule, key, to), until: null };
  let bound: number;
  if (rule.freq === 'daily') bound = e.day + shift;
  else if (rule.freq === 'weekly')
    bound = e.day + (weekday(e.day) === weekday(key) ? shift : Math.min(shift, 0));
  else bound = firstOfMonth(monthOf(e.day) + monthOf(to) - monthOf(key));
  const day = startThrough(rule, to, bound);

  const old = expandRule(
    e.rule,
    e.day,
    e.day,
    e.rule.until ?? Math.max(key, ...e.skip, ...Object.keys(moved).map(Number)),
  );
  if (e.rule.until !== null) {
    const same = expandRule({ ...rule, count: old.length }, day, day, Infinity);
    rule.until = same.at(-1) ?? day;
  }
  const follow = (k: number) => {
    if (rule.freq === 'daily') return k + shift;
    if (rule.freq === 'weekly') return weekday(k) === weekday(key) ? k + shift : k;
    return expandRule({ ...rule, count: old.indexOf(k) + 1 }, day, day, Infinity).at(-1) ?? k;
  };
  return prune({
    ...withRule(base, rule, day),
    skip: e.skip.map(follow),
    // The date that was dragged goes to its new place; other changed dates stay where they were put.
    moved: Object.fromEntries(
      Object.entries(moved).map(([k, m]) => [
        follow(Number(k)),
        Number(k) === key ? { ...m, day: next.day } : m,
      ]),
    ),
  });
}

/** Cuts a series in two at `key`. The second half starts on that date and keeps its own exceptions. */
export function splitAt(e: CalEvent, key: number, tailId: string): [CalEvent | null, CalEvent] {
  if (!e.rule) return [null, e];
  const before = expandRule(e.rule, e.day, e.day, key - 1).length;
  if (!before) return [null, e];
  const count = e.rule.count === null ? null : e.rule.count - before;
  const part = (keep: (k: number) => boolean) => ({
    skip: e.skip.filter(keep),
    moved: Object.fromEntries(Object.entries(e.moved).filter(([k]) => keep(Number(k)))),
  });
  return [
    { ...e, rule: { ...e.rule, count: null, until: key - 1 }, ...part((k) => k < key) },
    { ...e, id: tailId, day: key, rule: { ...e.rule, count }, ...part((k) => k >= key) },
  ];
}

export interface Edit {
  id: string;
  key: number;
  fields: Fields;
  rule: Rule | null;
  scope: Scope;
  /** Id for the second half when the series is split. */
  tailId: string;
}

export function applyEdit(events: CalEvent[], edit: Edit): CalEvent[] {
  return events.flatMap((e) => {
    if (e.id !== edit.id) return [e];
    if (!e.rule) return [single(e.id, edit.fields, edit.rule)];
    if (edit.scope === 'one') {
      const moved = { ...e.moved, [edit.key]: fieldsOf(edit.fields) };
      if (sameFields(edit.fields, { ...fieldsOf(e), day: edit.key })) delete moved[edit.key];
      return [{ ...e, moved }];
    }
    if (edit.scope === 'all') return [editAll(e, edit.key, edit.fields, edit.rule)];
    const [head, tail] = splitAt(e, edit.key, edit.tailId);
    // The rule on screen still has the full count; the second half only gets what is left of it.
    const untouched = sameRule(edit.rule, e.rule);
    const next = editAll(tail, edit.key, edit.fields, untouched ? tail.rule : edit.rule);
    return head && !isGone(head) ? [head, next] : [next];
  });
}

export function removeAt(events: CalEvent[], id: string, key: number, scope: Scope): CalEvent[] {
  return events.flatMap((e) => {
    if (e.id !== id) return [e];
    if (!e.rule || scope === 'all') return [];
    if (scope === 'later') {
      const [head] = splitAt(e, key, '');
      return head && !isGone(head) ? [head] : [];
    }
    const moved = { ...e.moved };
    delete moved[key];
    const next = { ...e, moved, skip: [...e.skip, key].sort((a, b) => a - b) };
    return isGone(next) ? [] : [next];
  });
}

/** Puts a removed or changed date back to what the rule says. */
export function restoreAt(events: CalEvent[], id: string, key: number): CalEvent[] {
  return events.map((e) => {
    if (e.id !== id) return e;
    const moved = { ...e.moved };
    delete moved[key];
    return { ...e, moved, skip: e.skip.filter((k) => k !== key) };
  });
}

export interface SeriesDate {
  key: number;
  state: 'normal' | 'skipped' | 'moved';
  at: Occurrence;
}

/** The next `limit` dates of a series from `from` on, with removed ones still in the list. */
export function seriesDates(e: CalEvent, from: number, limit: number, zone: string): SeriesDate[] {
  if (!e.rule) return [{ key: e.day, state: 'normal', at: toOccurrence(e, e.day, zone) }];
  let span = 60;
  let keys: number[] = [];
  while (span < 40_000) {
    keys = expandRule(e.rule, e.day, from, from + span);
    if (keys.length >= limit) break;
    span *= 4;
  }
  return keys.slice(0, limit).map((key) => ({
    key,
    state: e.skip.includes(key) ? 'skipped' : key in e.moved ? 'moved' : 'normal',
    at: toOccurrence(e, key, zone),
  }));
}

export interface TimeShift {
  day: number;
  from: number;
  to: number;
}
/** The next time a series kept in another zone changes its hour on this screen. */
export function nextTimeShift(e: CalEvent, from: number, zone: string): TimeShift | null {
  if (e.allDay || !e.rule || e.zone === zone) return null;
  const plain = { ...e, moved: {} };
  let last: number | null = null;
  for (const key of expandRule(e.rule, e.day, from, from + 400)) {
    const o = toOccurrence(plain, key, zone);
    if (last !== null && o.startMin !== last) return { day: o.fromDay, from: last, to: o.startMin };
    last = o.startMin;
  }
  return null;
}

/** Timed events that share time with `o`. All-day events never clash. */
export const clashes = (o: Occurrence, others: Occurrence[]) =>
  o.allDay
    ? []
    : others.filter((x) => !x.allDay && x.id !== o.id && x.start < o.end && x.end > o.start);
