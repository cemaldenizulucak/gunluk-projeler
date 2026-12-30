import { CalEvent, Fields, fieldsOf, single } from './events';
import { expandRule, isLastDay, isLastWeekday, MAX_COUNT, MonthBy, nthInMonth, Rule } from './rule';
import {
  clockChanges,
  DAY,
  DAY_MIN,
  dayOf,
  isZone,
  MINUTE,
  offsetAt,
  toInstant,
  toWall,
  weekday,
  ymd,
} from './time';

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const two = (n: number) => String(n).padStart(2, '0');

// ---------- writing ----------

const icsDay = (day: number) => {
  const { y, m, d } = ymd(day);
  return `${String(y).padStart(4, '0')}${two(m)}${two(d)}`;
};
const icsTime = (min: number) => `T${two(Math.floor(min / 60))}${two(min % 60)}00`;
const icsUtc = (ms: number) => {
  const w = toWall(ms, 'UTC');
  return `${icsDay(w.day)}${icsTime(w.min)}Z`;
};
const escapeText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines may not be longer than 75 bytes; the rest goes on lines that begin with a space. */
export function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > 75) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += ch;
    bytes += size;
  }
  return [...out, current].join('\r\n');
}

const stamp = (name: string, day: number, min: number, allDay: boolean, zone: string) =>
  allDay
    ? `${name};VALUE=DATE:${icsDay(day)}`
    : zone === 'UTC'
      ? `${name}:${icsDay(day)}${icsTime(min)}Z`
      : `${name};TZID=${zone}:${icsDay(day)}${icsTime(min)}`;

export function ruleToIcs(rule: Rule, e: Pick<Fields, 'day' | 'allDay' | 'zone'>): string {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  if (rule.every > 1) parts.push(`INTERVAL=${rule.every}`);
  if (rule.freq === 'weekly') parts.push(`BYDAY=${rule.days.map((d) => DAYS[d]).join()}`);
  if (rule.freq === 'monthly' || rule.freq === 'yearly') {
    const name = DAYS[weekday(e.day)];
    if (rule.freq === 'yearly') parts.push(`BYMONTH=${ymd(e.day).m}`);
    parts.push(
      {
        date: `BYMONTHDAY=${ymd(e.day).d}`,
        lastday: 'BYMONTHDAY=-1',
        nth: `BYDAY=${nthInMonth(e.day)}${name}`,
        lastweekday: `BYDAY=-1${name}`,
      }[rule.by],
    );
  }
  if (rule.count !== null) parts.push(`COUNT=${rule.count}`);
  if (rule.until !== null)
    parts.push(
      `UNTIL=${e.allDay ? icsDay(rule.until) : icsUtc(toInstant(rule.until, DAY_MIN - 1, e.zone))}`,
    );
  return parts.join(';');
}

const offsetText = (min: number) =>
  `${min < 0 ? '-' : '+'}${two(Math.floor(Math.abs(min) / 60))}${two(Math.abs(min) % 60)}`;

/** Spells out every clock change in the years covered, so that other apps do not have to know the zone. */
function zoneBlock(zone: string, from: number, to: number): string[] {
  const changes = clockChanges(zone, from, to);
  const start = toWall(from, zone);
  const first = offsetAt(from, zone);
  const block = (name: string, day: number, min: number, before: number, after: number) => [
    `BEGIN:${name}`,
    `DTSTART:${icsDay(day)}${icsTime(min)}`,
    `TZOFFSETFROM:${offsetText(before)}`,
    `TZOFFSETTO:${offsetText(after)}`,
    `END:${name}`,
  ];
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${zone}`,
    ...block('STANDARD', start.day, 0, first, first),
    ...changes.flatMap((c) => {
      const before = c.offset - c.by;
      // The onset is written in the wall time that was valid before the change.
      const wall = toWall(c.at + before * MINUTE, 'UTC');
      return block(c.by > 0 ? 'DAYLIGHT' : 'STANDARD', wall.day, wall.min, before, c.offset);
    }),
    'END:VTIMEZONE',
  ];
}

export function toIcs(
  events: CalEvent[],
  now: number,
  calendarName: (id: string) => string,
): string {
  const zones = new Map<string, { from: number; to: number }>();
  const useZone = (f: Fields) => {
    if (f.allDay || f.zone === 'UTC') return;
    const z = zones.get(f.zone) ?? { from: f.day, to: f.day };
    zones.set(f.zone, { from: Math.min(z.from, f.day), to: Math.max(z.to, f.day) });
  };
  const body = events.flatMap((e) => {
    const block = (f: Fields, extra: string[]) => {
      useZone(f);
      const end = f.allDay
        ? stamp('DTEND', f.day + Math.round(f.len / DAY_MIN), 0, true, f.zone)
        : (() => {
            const w = toWall(toInstant(f.day, f.min, f.zone) + f.len * MINUTE, f.zone);
            return stamp('DTEND', w.day, w.min, false, f.zone);
          })();
      return [
        'BEGIN:VEVENT',
        `UID:${escapeText(e.id)}`,
        `DTSTAMP:${icsUtc(now)}`,
        stamp('DTSTART', f.day, f.min, f.allDay, f.zone),
        end,
        ...extra,
        `SUMMARY:${escapeText(f.title)}`,
        ...(f.place ? [`LOCATION:${escapeText(f.place)}`] : []),
        ...(f.notes ? [`DESCRIPTION:${escapeText(f.notes)}`] : []),
        `CATEGORIES:${escapeText(calendarName(f.cal))}`,
        'END:VEVENT',
      ];
    };
    const at = (name: string, key: number) => stamp(name, key, e.min, e.allDay, e.zone);
    return [
      ...block(
        e,
        e.rule ? [`RRULE:${ruleToIcs(e.rule, e)}`, ...e.skip.map((k) => at('EXDATE', k))] : [],
      ),
      ...Object.entries(e.moved).flatMap(([k, m]) => block(m, [at('RECURRENCE-ID', Number(k))])),
    ];
  });
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//gunluk-projeler//Standing Calendar//EN',
    'CALSCALE:GREGORIAN',
    ...[...zones].flatMap(([zone, z]) =>
      zoneBlock(zone, (z.from - 366) * DAY, (z.to + 5 * 366) * DAY),
    ),
    ...body,
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

// ---------- reading ----------

interface Line {
  name: string;
  params: Record<string, string>;
  value: string;
}
class IcsError extends Error {}

function readLine(raw: string): Line | null {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < raw.length && colon < 0; i++) {
    if (raw[i] === '"') quoted = !quoted;
    else if (raw[i] === ':' && !quoted) colon = i;
  }
  if (colon < 0) return null;
  const [name, ...rest] = raw.slice(0, colon).match(/(?:[^;"]|"[^"]*")+/g) ?? [''];
  const params: Record<string, string> = {};
  for (const p of rest) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: raw.slice(colon + 1) };
}

const unescapeText = (s: string) =>
  s.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

/** Names that Outlook writes instead of the usual ones. */
const WINDOWS_ZONES: Record<string, string> = {
  'Turkey Standard Time': 'Europe/Istanbul',
  'GMT Standard Time': 'Europe/London',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Central European Standard Time': 'Europe/Warsaw',
  'Central Europe Standard Time': 'Europe/Budapest',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'GTB Standard Time': 'Europe/Bucharest',
  'FLE Standard Time': 'Europe/Kiev',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
  'India Standard Time': 'Asia/Kolkata',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'China Standard Time': 'Asia/Shanghai',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'Arabian Standard Time': 'Asia/Dubai',
};

function findZone(tzid: string): string | null {
  if (WINDOWS_ZONES[tzid]) return WINDOWS_ZONES[tzid];
  if (/^[+-]/.test(tzid)) return null;
  if (isZone(tzid)) return tzid;
  // "/example.org/20240101/Europe/Berlin"
  const tail = tzid.split('/').slice(-2).join('/');
  return tail.includes('/') && isZone(tail) ? tail : null;
}

interface Moment {
  day: number;
  min: number;
  allDay: boolean;
  zone: string;
}

export interface Imported {
  events: CalEvent[];
  /** Things that could not be kept, in words for the person importing. */
  notes: string[];
}

/** `calendarId` finds the calendar with the name written in the file; all other events go to `cal`. */
export function fromIcs(
  text: string,
  zone: string,
  cal: string,
  calendarId: (name: string) => string | undefined = () => undefined,
): Imported {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text))
    throw new Error('This is not a calendar file. It should start with BEGIN:VCALENDAR.');
  const notes = new Set<string>();
  const blocks: Line[][] = [];
  let block: Line[] | null = null;
  let depth = 0;
  for (const raw of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const line = readLine(raw);
    if (!line) continue;
    const kind = line.value.trim().toUpperCase();
    if (line.name === 'BEGIN' && kind === 'VEVENT') block = [];
    else if (line.name === 'END' && kind === 'VEVENT') {
      if (block) blocks.push(block);
      block = null;
    } else if (block) {
      // Alarms sit inside events and have a DESCRIPTION of their own.
      if (line.name === 'BEGIN') depth++;
      else if (line.name === 'END') depth--;
      else if (!depth) block.push(line);
    }
  }

  const readMoment = (line: Line): Moment => {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(line.value.trim());
    if (!m) throw new IcsError(`has a date that cannot be read (${line.value.slice(0, 30)})`);
    const day = dayOf(+m[1], +m[2], +m[3]);
    const real = ymd(day);
    if (real.m !== +m[2] || real.d !== +m[3] || +(m[4] ?? 0) > 23 || +(m[5] ?? 0) > 59)
      throw new IcsError(`has a date that does not exist (${line.value})`);
    if (m[4] === undefined) return { day, min: 0, allDay: true, zone };
    let own = zone;
    if (m[7]) own = 'UTC';
    else if (line.params['TZID']) {
      const found = findZone(line.params['TZID']);
      if (found) own = found;
      else
        notes.add(
          `The time zone "${line.params['TZID']}" is unknown. Its events use ${zone} instead.`,
        );
    }
    return { day, min: +m[4] * 60 + +m[5], allDay: false, zone: own };
  };
  /** A date written in any zone, as a day of the series. */
  const keyOf = (line: Line, e: Fields) => {
    const at = readMoment(line);
    return at.allDay || e.allDay ? at.day : toWall(toInstant(at.day, at.min, at.zone), e.zone).day;
  };

  const readFields = (lines: Line[]): Fields => {
    const get = (name: string) => lines.find((l) => l.name === name);
    const startLine = get('DTSTART');
    if (!startLine) throw new IcsError('has no start date');
    const start = readMoment(startLine);
    let len = start.allDay ? DAY_MIN : 0;
    const endLine = get('DTEND');
    const lenLine = get('DURATION');
    if (endLine) {
      const end = readMoment(endLine);
      len = start.allDay
        ? (end.day - start.day) * DAY_MIN
        : (toInstant(end.day, end.min, end.zone) - toInstant(start.day, start.min, start.zone)) /
          MINUTE;
    } else if (lenLine) {
      const p = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(
        lenLine.value.trim(),
      );
      if (p)
        len =
          +(p[1] ?? 0) * 7 * DAY_MIN + +(p[2] ?? 0) * DAY_MIN + +(p[3] ?? 0) * 60 + +(p[4] ?? 0);
    }
    return {
      title: unescapeText(get('SUMMARY')?.value ?? '').trim(),
      cal: calendarId(unescapeText(get('CATEGORIES')?.value ?? '').trim()) ?? cal,
      ...start,
      len: start.allDay ? Math.max(DAY_MIN, Math.ceil(len / DAY_MIN) * DAY_MIN) : Math.max(0, len),
      place: unescapeText(get('LOCATION')?.value ?? ''),
      notes: unescapeText(get('DESCRIPTION')?.value ?? ''),
    };
  };

  const events = new Map<string, CalEvent>();
  const changes: { uid: string; lines: Line[] }[] = [];
  const attempt = (lines: Line[], run: () => void) => {
    try {
      run();
    } catch (error) {
      if (!(error instanceof IcsError)) throw error;
      const title = lines.find((l) => l.name === 'SUMMARY')?.value ?? 'An event without a title';
      notes.add(`"${unescapeText(title)}" ${error.message}. It was left out.`);
    }
  };

  blocks.forEach((lines, i) => {
    const get = (name: string) => lines.find((l) => l.name === name);
    const uid = unescapeText(get('UID')?.value.trim() || `imported-${i}`);
    if (get('RECURRENCE-ID')) return void changes.push({ uid, lines });
    if (get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED') return;
    attempt(lines, () => {
      const fields = readFields(lines);
      const ruleLine = get('RRULE');
      let event = single(uid, fields);
      if (ruleLine) {
        const read = ruleFromIcs(ruleLine.value, fields);
        if (typeof read === 'string')
          notes.add(
            `"${fields.title}" repeats in a way that is not supported (${read}). Only its first date was kept.`,
          );
        else event = single(uid, { ...fields, day: read.day }, read.rule);
      }
      if (get('RDATE')) notes.add(`"${fields.title}" has extra single dates. They were left out.`);
      for (const ex of lines.filter((l) => l.name === 'EXDATE'))
        for (const value of ex.value.split(',')) event.skip.push(keyOf({ ...ex, value }, event));
      events.set(uid, event);
    });
  });

  for (const { uid, lines } of changes)
    attempt(lines, () => {
      const idLine = lines.find((l) => l.name === 'RECURRENCE-ID')!;
      const series = events.get(uid);
      const cancelled = lines.some(
        (l) => l.name === 'STATUS' && l.value.trim().toUpperCase() === 'CANCELLED',
      );
      if (!series?.rule) {
        // The file holds one changed date without its series: keep it as an event of its own.
        if (!cancelled)
          events.set(`${uid}#${idLine.value}`, single(`${uid}#${idLine.value}`, readFields(lines)));
        return;
      }
      const key = keyOf(idLine, series);
      if (cancelled) series.skip.push(key);
      else series.moved[key] = fieldsOf(readFields(lines));
    });

  for (const e of events.values()) {
    if (!e.rule) {
      e.skip = [];
      continue;
    }
    const real = (k: number) => expandRule(e.rule!, e.day, k, k).length === 1;
    e.skip = [...new Set(e.skip.filter((k) => real(k) && !(k in e.moved)))].sort((a, b) => a - b);
    for (const k of Object.keys(e.moved)) if (!real(Number(k))) delete e.moved[Number(k)];
  }
  return { events: [...events.values()], notes: [...notes] };
}

/** Returns the rule with a start that fits it, or the part that is not supported. */
export function ruleFromIcs(
  text: string,
  e: Pick<Fields, 'day' | 'min' | 'allDay' | 'zone'>,
): { rule: Rule; day: number } | string {
  const p: Record<string, string> = {};
  for (const part of text.trim().toUpperCase().split(';')) {
    const [k, v] = part.split('=');
    if (k) p[k] = v ?? '';
  }
  const known = ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'WKST'];
  const odd = Object.keys(p).find((k) => !known.includes(k));
  if (odd) return `${odd}=${p[odd]}`;
  let freq = p['FREQ']?.toLowerCase();
  if (freq !== 'daily' && freq !== 'weekly' && freq !== 'monthly' && freq !== 'yearly')
    return `FREQ=${p['FREQ']}`;
  const every = Number(p['INTERVAL'] ?? 1);
  if (!Number.isInteger(every) || every < 1 || every > 999) return `INTERVAL=${p['INTERVAL']}`;
  if (
    p['WKST'] &&
    p['WKST'] !== 'MO' &&
    freq === 'weekly' &&
    every > 1 &&
    (p['BYDAY'] ?? '').includes(',')
  )
    return `WKST=${p['WKST']}`;

  const byDay = (p['BYDAY'] ?? '')
    .split(',')
    .filter(Boolean)
    .map((v) => /^([+-]?\d)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(v));
  if (byDay.includes(null)) return `BYDAY=${p['BYDAY']}`;
  const own = ymd(e.day);
  const rule: Rule = { freq, every, days: [], by: 'date', count: null, until: null };
  let day = e.day;

  if (freq === 'daily' && byDay.length && every === 1) freq = rule.freq = 'weekly';
  if (freq === 'daily' || freq === 'weekly') {
    if (
      p['BYMONTHDAY'] ||
      p['BYMONTH'] ||
      (freq === 'daily' && byDay.length) ||
      byDay.some((m) => m![1])
    )
      return text;
    if (freq === 'weekly') {
      const days = byDay.length ? byDay.map((m) => DAYS.indexOf(m![2])) : [weekday(day)];
      rule.days = [...new Set(days)].sort((a, b) => a - b);
      while (!rule.days.includes(weekday(day))) day++;
    }
  } else {
    if (byDay.length > 1 || (byDay.length && p['BYMONTHDAY'])) return text;
    if (p['BYMONTH'] && (freq === 'monthly' || p['BYMONTH'] !== String(own.m)))
      return `BYMONTH=${p['BYMONTH']}`;
    // The start has to be a date of the rule itself, because the rule reads its day from there.
    let by: MonthBy = 'date';
    let fits = true;
    if (byDay.length) {
      const nth = Number(byDay[0]![1] ?? 0);
      if (!nth || nth < -1 || nth > 5) return `BYDAY=${p['BYDAY']}`;
      by = nth === -1 ? 'lastweekday' : 'nth';
      fits =
        DAYS[weekday(day)] === byDay[0]![2] &&
        (nth === -1 ? isLastWeekday(day) : nthInMonth(day) === nth);
    } else if (p['BYMONTHDAY']) {
      by = p['BYMONTHDAY'] === '-1' ? 'lastday' : 'date';
      fits = by === 'lastday' ? isLastDay(day) : String(own.d) === p['BYMONTHDAY'];
    }
    if (!fits) return text;
    rule.by = by;
  }

  if (p['COUNT']) {
    rule.count = Number(p['COUNT']);
    if (!Number.isInteger(rule.count) || rule.count < 1) return `COUNT=${p['COUNT']}`;
    if (rule.count > MAX_COUNT) return `COUNT=${p['COUNT']}`;
  }
  if (p['UNTIL']) {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/.exec(p['UNTIL']);
    if (!m) return `UNTIL=${p['UNTIL']}`;
    let last = { day: dayOf(+m[1], +m[2], +m[3]), min: m[4] ? +m[4] * 60 + +m[5] : DAY_MIN };
    if (m[6] && !e.allDay) last = toWall(last.day * DAY + last.min * MINUTE, e.zone);
    // The limit is an instant: a repeat later on that same day is already past it.
    rule.until = Math.max(day, !e.allDay && last.min < e.min ? last.day - 1 : last.day);
  }
  return { rule, day };
}
