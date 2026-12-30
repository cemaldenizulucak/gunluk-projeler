import { computed, inject, Injectable, signal } from '@angular/core';
import {
  allOccurrences, applyEdit, CalEvent, Edit, Fields, fieldsAt, fieldsOf, Occurrence, removeAt, restoreAt,
  sameFields, Scope, single, toOccurrence,
} from './engine/events'; // prettier-ignore
import { MONTHS, shortDay, zoneCity } from './engine/format';
import { fitBy, Rule, sameRule } from './engine/rule';
import { sampleEvents } from './engine/sample';
import {
  ClockChange, clockChanges, firstOfMonth, isZone, localZone, monthOf, toInstant, toWall, weekStart, ymd,
} from './engine/time'; // prettier-ignore
import { EventDb } from './event-db';

export type View = 'day' | 'week' | 'month';
export interface Calendar {
  id: string;
  name: string;
  hidden: boolean;
}
/** The event open in the panel. Nothing in it is saved, but the calendar already shows it. */
export interface Draft extends Edit {
  isNew: boolean;
  before: Fields;
  beforeRule: Rule | null;
}
export interface Notice {
  text: string;
  actions: { label: string; run: () => void }[];
}
interface Settings {
  view: View;
  zone: string;
  second: string;
  calendars: Calendar[];
}

const SETTINGS_KEY = 'standing:settings';
const CALENDARS: Calendar[] = [
  { id: 'work', name: 'Work', hidden: false },
  { id: 'home', name: 'Home', hidden: false },
  { id: 'health', name: 'Health', hidden: false },
  { id: 'travel', name: 'Away', hidden: false },
];

function readSettings(): Settings {
  const base: Settings = { view: 'week', zone: localZone(), second: '', calendars: CALENDARS };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    return {
      view: raw.view === 'day' || raw.view === 'month' ? raw.view : 'week',
      zone: typeof raw.zone === 'string' && isZone(raw.zone) ? raw.zone : base.zone,
      second: typeof raw.second === 'string' && raw.second && isZone(raw.second) ? raw.second : '',
      calendars: CALENDARS.map((c) => {
        const own = Array.isArray(raw.calendars) ? raw.calendars.find((x) => x?.id === c.id) : null;
        return own
          ? { id: c.id, name: String(own.name).slice(0, 30) || c.name, hidden: own.hidden === true }
          : c;
      }),
    };
  } catch {
    return base;
  }
}

let counter = 0;
const newId = () =>
  `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

@Injectable({ providedIn: 'root' })
export class CalendarStore {
  private readonly db = inject(EventDb);
  private readonly settings = signal(readSettings());
  private readonly past = signal<CalEvent[][]>([]);
  private readonly future = signal<CalEvent[][]>([]);

  readonly events = signal<CalEvent[]>([]);
  readonly status = signal<'loading' | 'ready' | 'unsaved'>('loading');
  readonly draft = signal<Draft | null>(null);
  /** A date being dragged; shown as if it was dropped already. */
  readonly drag = signal<Edit | null>(null);
  readonly notice = signal<Notice | null>(null);
  readonly now = signal(Date.now());
  /** On phones the week view shows three days. */
  readonly narrow = signal(false);

  readonly view = computed(() => this.settings().view);
  readonly zone = computed(() => this.settings().zone);
  readonly second = computed(() =>
    this.settings().second === this.zone() ? '' : this.settings().second,
  );
  readonly calendars = computed(() => this.settings().calendars);
  readonly today = computed(() => toWall(this.now(), this.zone()).day);
  readonly focus = signal(toWall(Date.now(), this.settings().zone).day);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  /** First and last day on screen. */
  readonly range = computed(() => {
    const day = this.focus();
    if (this.view() === 'day') return { from: day, to: day };
    if (this.view() === 'week') {
      const from = this.narrow() ? day : weekStart(day);
      return { from, to: from + (this.narrow() ? 2 : 6) };
    }
    const month = monthOf(day);
    return { from: weekStart(firstOfMonth(month)), to: weekStart(firstOfMonth(month + 1) - 1) + 6 };
  });

  readonly title = computed(() => {
    const { from, to } = this.range();
    const a = ymd(this.view() === 'month' ? this.focus() : from);
    const b = ymd(this.view() === 'month' ? this.focus() : to);
    const name = (m: number) => MONTHS[m - 1];
    if (a.m === b.m) return { text: name(a.m), year: `${a.y}` };
    const short = (m: number) => name(m).slice(0, 3);
    return {
      text: `${short(a.m)}${a.y === b.y ? '' : ` ${a.y}`} to ${short(b.m)}`,
      year: `${b.y}`,
    };
  });

  /** What the events would be if the open draft was saved. The panel, the grid and saving all use this one path. */
  readonly preview = computed(() => {
    const draft = this.draft();
    let events = this.events();
    if (draft) events = this.withDraft(events, draft);
    const drag = this.drag();
    return drag ? applyEdit(events, drag) : events;
  });

  readonly visible = computed(() => {
    const hidden = new Set(
      this.calendars()
        .filter((c) => c.hidden)
        .map((c) => c.id),
    );
    const open = this.draft()?.id;
    return this.preview().filter((e) => !hidden.has(e.cal) || e.id === open);
  });

  readonly shown = computed(() => {
    const { from, to } = this.range();
    return allOccurrences(this.visible(), from, to, this.zone());
  });

  readonly dirty = computed(() => {
    const d = this.draft();
    return !!d && (d.isNew || !sameFields(d.fields, d.before) || !sameRule(d.rule, d.beforeRule));
  });

  /** Clock changes on the days shown, in every zone that matters for them. */
  readonly clockNotes = computed(() => {
    if (this.view() === 'month') return [];
    const { from, to } = this.range();
    const mine = this.zone();
    const zones = new Set([
      mine,
      this.second(),
      ...this.shown()
        .filter((o) => !o.allDay)
        .map((o) => o.zone),
    ]);
    zones.delete('');
    const start = toInstant(from, 0, mine);
    const end = toInstant(to + 1, 0, mine);
    const changes = [...zones].flatMap((z) => clockChanges(z, start, end));
    const own = changes.find((c) => c.zone === mine);
    return changes.map((c) => this.clockText(c, own));
  });

  private clockText(c: ClockChange, own: ClockChange | undefined): string {
    const size = Math.abs(c.by) === 60 ? '1 hour' : `${Math.abs(c.by)} minutes`;
    const day = toWall(c.at, c.zone).day;
    const text = `Clocks in ${zoneCity(c.zone)} go ${c.by > 0 ? 'forward' : 'back'} ${size} on ${shortDay(day)}.`;
    if (c === own || own) return text;
    return `${text} From then on, events kept in ${zoneCity(c.zone)} time are ${size} ${c.by > 0 ? 'earlier' : 'later'} here.`;
  }

  async load(): Promise<void> {
    try {
      const saved = await this.db.load();
      if (saved) this.events.set(saved);
      else {
        this.events.set(sampleEvents(this.today(), this.zone()));
        await this.db.save(this.events());
      }
      this.status.set('ready');
    } catch {
      if (!this.events().length) this.events.set(sampleEvents(this.today(), this.zone()));
      this.status.set('unsaved');
    }
  }

  private set(events: CalEvent[]): void {
    this.events.set(events);
    this.db.save(events).then(
      () => this.status.set('ready'),
      () => this.status.set('unsaved'),
    );
  }

  private commit(events: CalEvent[]): void {
    this.past.update((p) => [...p.slice(-99), this.events()]);
    this.future.set([]);
    this.set(events);
  }

  undo(): void {
    const last = this.past().at(-1);
    if (!last) return;
    this.future.update((f) => [...f, this.events()]);
    this.past.update((p) => p.slice(0, -1));
    this.draft.set(null);
    this.notice.set(null);
    this.set(last);
  }

  redo(): void {
    const next = this.future().at(-1);
    if (!next) return;
    this.past.update((p) => [...p, this.events()]);
    this.future.update((f) => f.slice(0, -1));
    this.draft.set(null);
    this.notice.set(null);
    this.set(next);
  }

  private say(text: string, actions: Notice['actions'] = []): void {
    this.notice.set({ text, actions });
  }

  // ---------- moving around ----------

  private patchSettings(patch: Partial<Settings>): void {
    this.settings.update((s) => ({ ...s, ...patch }));
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings()));
    } catch {
      // Private windows can refuse storage; the settings then last until the page is closed.
    }
  }
  setView = (view: View) => this.patchSettings({ view });
  setZone(zone: string): void {
    this.patchSettings({ zone });
  }
  setSecond = (second: string) => this.patchSettings({ second });
  patchCalendar(id: string, patch: Partial<Calendar>): void {
    this.patchSettings({
      calendars: this.calendars().map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  }
  calendarName = (id: string) => this.calendars().find((c) => c.id === id)?.name ?? id;

  goTo = (day: number) => this.focus.set(day);
  openDay(day: number): void {
    this.focus.set(day);
    this.setView('day');
  }
  step(by: 1 | -1): void {
    const day = this.focus();
    if (this.view() === 'month') {
      const month = monthOf(day) + by;
      this.focus.set(Math.min(firstOfMonth(month) + ymd(day).d - 1, firstOfMonth(month + 1) - 1));
    } else this.focus.set(day + by * (this.view() === 'day' ? 1 : this.narrow() ? 3 : 7));
  }

  // ---------- the draft in the panel ----------

  private withDraft(events: CalEvent[], d: Draft): CalEvent[] {
    if (d.isNew) return [...events, single(d.id, d.fields, d.rule)];
    // An untouched draft must not turn into an exception or a split.
    return sameFields(d.fields, d.before) && sameRule(d.rule, d.beforeRule)
      ? events
      : applyEdit(events, d);
  }

  /** Whether a date on screen belongs to what the panel is editing. */
  readonly isOpen = computed(() => {
    const d = this.draft();
    return (o: Occurrence) => {
      if (!d) return false;
      if (d.isNew) return o.eventId === d.id;
      if (d.scope === 'one' || !d.beforeRule)
        return o.eventId === d.id && (!d.beforeRule || o.key === d.key);
      if (d.scope === 'all') return o.eventId === d.id;
      return o.eventId === d.tailId || (o.eventId === d.id && o.key >= d.key);
    };
  });

  /** Closes the open draft. Unsaved work can be brought back from the message. */
  private leaveDraft(): void {
    const d = this.draft();
    if (d && this.dirty() && !(d.isNew && !d.fields.title))
      this.say(`Changes to “${d.fields.title || 'the event'}” were not saved.`, [
        { label: 'Bring back', run: () => (this.draft.set(d), this.notice.set(null)) },
      ]);
    this.draft.set(null);
  }

  open(eventId: string, key: number): void {
    const now = this.draft();
    if (
      now &&
      (now.id === eventId || now.tailId === eventId) &&
      (now.isNew || now.key === key || this.dirty())
    )
      return;
    const event = this.events().find((e) => e.id === eventId);
    if (!event) return;
    this.leaveDraft();
    const fields = fieldsAt(event, key);
    this.draft.set({
      isNew: false, id: eventId, key, fields, rule: event.rule, scope: 'one', tailId: newId(), before: fields, beforeRule: event.rule,
    }); // prettier-ignore
  }

  create(patch: Partial<Fields> & { day: number }): void {
    this.leaveDraft();
    const fields: Fields = {
      title: '', cal: this.calendars().find((c) => !c.hidden)?.id ?? 'work', allDay: false, min: 540, len: 60,
      zone: this.zone(), place: '', notes: '', ...patch,
    }; // prettier-ignore
    const id = newId();
    this.draft.set({
      isNew: true,
      id,
      key: fields.day,
      fields,
      rule: null,
      scope: 'all',
      tailId: id,
      before: fields,
      beforeRule: null,
    });
  }

  /** New event in the next full hour, or at 09:00 when another day is on screen. */
  createHere(): void {
    const { from, to } = this.range();
    const now = toWall(this.now(), this.zone());
    const onScreen =
      this.view() !== 'month' && now.day >= from && now.day <= to && now.min < 22 * 60;
    this.create(
      onScreen
        ? { day: now.day, min: (Math.floor(now.min / 60) + 1) * 60 }
        : { day: this.focus(), min: 540 },
    );
  }

  patchFields(patch: Partial<Fields>): void {
    this.draft.update((d) => {
      if (!d) return d;
      const fields = { ...d.fields, ...patch };
      let { rule } = d;
      // A rule reads its weekday or day of the month from the date, so it follows the date.
      if (
        rule &&
        fields.day !== d.fields.day &&
        (d.isNew || !sameRule(rule, d.beforeRule) || !d.beforeRule)
      ) {
        if (rule.freq === 'weekly' && rule.days.length === 1)
          rule = { ...rule, days: [(((fields.day + 3) % 7) + 7) % 7] };
        else rule = { ...rule, by: fitBy(rule.by, fields.day) };
      }
      return { ...d, fields, rule };
    });
  }

  setRule(rule: Rule | null): void {
    this.draft.update((d) => {
      if (!d) return d;
      // A rule belongs to a series, never to one date of it.
      const scope: Scope = d.scope === 'one' && !sameRule(rule, d.beforeRule) ? 'later' : d.scope;
      return { ...d, rule, scope };
    });
  }

  setScope(scope: Scope): void {
    this.draft.update((d) =>
      d ? { ...d, scope, rule: scope === 'one' ? d.beforeRule : d.rule } : d,
    );
  }

  save(): void {
    const d = this.draft();
    if (!d) return;
    if (this.dirty()) this.commit(this.withDraft(this.events(), d));
    this.draft.set(null);
    this.notice.set(null);
    const hidden = this.calendars().find((c) => c.id === d.fields.cal && c.hidden);
    if (hidden)
      this.say(`Saved in “${hidden.name}”, which is hidden.`, [
        {
          label: 'Show it',
          run: () => (this.patchCalendar(hidden.id, { hidden: false }), this.notice.set(null)),
        },
      ]);
  }

  cancel(): void {
    this.leaveDraft();
  }

  remove(): void {
    const d = this.draft();
    if (!d) return;
    this.draft.set(null);
    if (d.isNew) return;
    this.commit(removeAt(this.events(), d.id, d.key, d.scope));
    const name = `“${d.before.title || 'Untitled'}”`;
    const what =
      !d.beforeRule || d.scope === 'all'
        ? `${name} was deleted.`
        : d.scope === 'one'
          ? `${name} on ${shortDay(d.before.day)} was deleted.`
          : `${name} now ends before ${shortDay(d.before.day)}.`;
    this.say(what, [{ label: 'Undo', run: () => this.undo() }]);
  }

  restore(eventId: string, key: number): void {
    this.commit(restoreAt(this.events(), eventId, key));
    this.draft.set(null);
    this.open(eventId, key);
  }

  // ---------- dragging ----------

  /** The edit that puts an occurrence at a new place on this screen. */
  movedTo(o: Occurrence, day: number, min: number, len: number): Edit {
    const at = o.allDay
      ? { day: o.day + day - o.fromDay, min: o.min }
      : toWall(toInstant(day, min, this.zone()), o.zone);
    const d = this.draft();
    const rule = this.preview().find((e) => e.id === o.eventId)?.rule ?? null;
    return {
      id: o.eventId,
      key: o.key,
      fields: { ...fieldsOf(o), ...at, len },
      rule,
      scope: 'one',
      tailId: d?.tailId ?? newId(),
    };
  }

  drop(edit: Edit): void {
    this.drag.set(null);
    const d = this.draft();
    // The event in the panel stays a draft: dragging it is the same as typing another time.
    if (d && (edit.id === d.id || edit.id === d.tailId)) {
      if (d.isNew || !d.beforeRule || edit.key === d.key || edit.id === d.tailId) {
        const { day, min, len } = edit.fields;
        this.patchFields(
          d.isNew || !d.beforeRule || edit.key === d.key ? { day, min, len } : { min, len },
        );
        return;
      }
    }
    const before = this.events();
    const series = before.find((e) => e.id === edit.id);
    if (!series) return;
    const was = fieldsAt(series, edit.key);
    if (sameFields(was, edit.fields)) return;
    if (d) this.leaveDraft();
    this.commit(applyEdit(before, edit));
    const name = edit.fields.title || 'Untitled';
    const undo = { label: 'Undo', run: () => this.undo() };
    if (!series.rule) return this.say(`Moved “${name}”.`, [undo]);
    // One date is the safe guess. The wider choices start again from the calendar as it was.
    const widen = (scope: Scope, text: string) => () => {
      this.set(applyEdit(before, { ...edit, rule: series.rule, scope, tailId: newId() }));
      this.say(text, [undo]);
    };
    this.say(`Changed only ${shortDay(was.day)} of “${name}”.`, [
      {
        label: 'This and later',
        run: widen('later', `Changed “${name}” from ${shortDay(was.day)} on.`),
      },
      { label: 'All dates', run: widen('all', `Changed all dates of “${name}”.`) },
      undo,
    ]);
  }

  // ---------- files ----------

  importEvents(list: CalEvent[]): void {
    const ids = new Set(list.map((e) => e.id));
    this.commit([...this.events().filter((e) => !ids.has(e.id)), ...list]);
    this.say(`Added ${list.length} ${list.length === 1 ? 'event' : 'events'}.`, [
      { label: 'Undo', run: () => this.undo() },
    ]);
    const next = list.map((e) => e.day).sort((a, b) => a - b);
    const day = next.find((k) => k >= this.today()) ?? next.at(-1);
    if (day !== undefined && !list.some((e) => e.rule)) this.goTo(day);
  }

  clear(): void {
    this.draft.set(null);
    this.commit([]);
    this.say('The calendar is empty.', [{ label: 'Undo', run: () => this.undo() }]);
  }

  occurrence(e: CalEvent, key: number): Occurrence {
    return toOccurrence(e, key, this.zone());
  }
}
