import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Block, blockText, Board } from './engine/board';
import {
  Assign, HISTORY_WEEKS, Person, planOf, problemOf, Roster, Slot, Week, Wish,
} from './engine/model'; // prettier-ignore
import { Fix, fixPerson, Mode, Result } from './engine/plan';
import { sampleRoster } from './engine/sample';
import { emptyRoster, readRoster } from './engine/saved';
import { monday, shortDay, today } from './engine/time';
import { Planner } from './planner';

export type Selection = { kind: 'slot'; id: string } | { kind: 'person'; id: string } | null;
/** What happens if this person gets the slot. */
export interface Option {
  person: Person;
  state: 'holds' | 'free' | 'swap' | 'moves' | 'blocked';
  text: string;
  blocks: Block[];
}
interface Outcome {
  roster: Roster;
  week: number;
  mode: Mode;
  result: Result;
  changes: { slot: Slot; from: string; to: string }[];
}

const KEY = 'handover:roster';

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class RosterStore {
  private readonly planner = inject(Planner);

  private readonly next = monday(today()) + 7;
  private readonly saved = readRoster(stored());
  readonly roster = signal<Roster>(this.saved ?? sampleRoster(this.next));
  readonly week = signal(this.next);
  readonly selection = signal<Selection>(null);
  readonly dragging = signal<string | null>(null);
  readonly notice = signal('');
  /** While the planner runs: what it is doing and its best plan so far. */
  readonly stage = signal<string | null>(null);
  private readonly preview = signal<Assign | null>(null);
  private readonly outcome = signal<Outcome | null>(null);
  private readonly past = signal<Roster[]>([]);
  private readonly future = signal<Roster[]>([]);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);
  readonly saveFailed = signal(false);

  readonly problem = computed(() => problemOf(this.roster(), this.week()));
  readonly slots = computed(() => this.problem().slots);
  readonly plan = computed(() => planOf(this.roster(), this.week(), this.slots()));
  readonly board = computed(
    () => new Board(this.problem(), { ...(this.preview() ?? this.plan().assign) }),
  );
  readonly broken = computed(() => this.board().broken());
  readonly open = computed(() => this.board().open.map((i) => this.slots()[i]));
  readonly locked = computed(() => new Set(this.plan().locked));
  /** The last answer of the planner, as long as nothing was changed since. */
  readonly answer = computed(() => {
    const o = this.outcome();
    return o && o.roster === this.roster() && o.week === this.week() ? o : null;
  });
  readonly balance = computed(() => {
    const { people, byDay } = this.board();
    const { past } = this.problem();
    return people.map((person, p) => {
      let { nights, weekends } = past[person.id] ?? { nights: 0, weekends: 0 };
      for (let d = 0; d < 7; d++) {
        const s = this.slots()[byDay[p * 7 + d]];
        if (s?.night) nights++;
        if (s?.weekend) weekends++;
      }
      return { person, nights, weekends };
    });
  });
  readonly balanceWeeks = HISTORY_WEEKS + 1;

  /** The slot people are being compared for: the dragged one, or the selected one. */
  readonly probe = computed(() => {
    const s = this.selection();
    const id = this.dragging() ?? (s?.kind === 'slot' ? s.id : null);
    return this.slots().some((x) => x.id === id) ? id : null;
  });
  readonly options = computed(() => {
    const id = this.probe();
    return id && !this.stage() ? this.optionsFor(id) : [];
  });

  constructor() {
    effect(() => {
      const roster = this.roster();
      try {
        localStorage.setItem(KEY, JSON.stringify(roster));
        untracked(() => this.saveFailed.set(false));
      } catch {
        untracked(() => this.saveFailed.set(true));
      }
    });
    if (!this.saved) void this.run('fresh');
  }

  slot = (id: string) => this.slots().find((s) => s.id === id);
  person = (id: string) => this.roster().people.find((p) => p.id === id);
  nameOf = (id: string | undefined) => (id && this.person(id)?.name) || 'Open';
  why = (blocks: Block[]) => blocks.map((b) => blockText(b, this.slots()));

  // Changes -------------------------------------------------------------------------------------

  commit(change: (r: Roster) => Roster) {
    const before = this.roster();
    const after = change(before);
    if (after === before) return;
    this.stop();
    this.past.update((p) => [...p.slice(-99), before]);
    this.future.set([]);
    this.notice.set('');
    this.roster.set(after);
  }

  undo() {
    this.step(this.past, this.future, 'Undone');
  }
  redo() {
    this.step(this.future, this.past, 'Redone');
  }
  private step(from: typeof this.past, to: typeof this.past, text: string) {
    const r = from().at(-1);
    if (!r) return;
    this.stop();
    to.update((x) => [...x, this.roster()]);
    from.update((x) => x.slice(0, -1));
    this.roster.set(r);
    this.notice.set(text);
  }

  private setWeek(change: (w: Week) => Week) {
    const at = this.week();
    const plan = this.plan();
    this.commit((r) => ({
      ...r,
      weeks: { ...r.weeks, [at]: change(plan) },
    }));
  }

  /** Everybody for one slot, with the day's other shift of that person taken into account. */
  private optionsFor(id: string): Option[] {
    const board = new Board(this.problem(), this.plan().assign);
    const slots = this.slots();
    const s = slots.findIndex((x) => x.id === id);
    const holder = board.holder[s];
    board.take(s);
    return this.roster().people.map((person, p): Option => {
      if (p === holder) {
        const blocks = board.blocks(p, s);
        return { person, state: 'holds', text: blocks.length ? '' : 'Has this shift', blocks };
      }
      const same = board.slotOn(p, slots[s].day);
      if (same >= 0) board.take(same);
      const blocks = board.blocks(p, s);
      let state: Option['state'] = blocks.length ? 'blocked' : 'free';
      let text = blocks.length ? blockText(blocks[0], slots) : 'Can take it';
      if (same >= 0 && !blocks.length) {
        board.put(p, s);
        const back = holder >= 0 && board.can(holder, same);
        board.take(s);
        state = back ? 'swap' : 'moves';
        text = back
          ? `Can swap ${slots[same].name} with ${board.people[holder].name}`
          : `Would leave ${slots[same].name} ${slots[same].skill} open`;
      }
      if (same >= 0) board.put(p, same);
      return { person, state, text, blocks };
    });
  }

  /** Gives a slot to a person. Against a rule only when `force` is set; then it is also locked. */
  give(id: string, personId: string, force = false) {
    const option = this.optionsFor(id).find((o) => o.person.id === personId);
    const slot = this.slot(id);
    if (!option || !slot || option.state === 'holds') return;
    const label = `${shortDay(slot.day)} ${slot.name}`;
    const untrained = option.blocks.some((b) => b.kind === 'skill');
    if (option.state === 'blocked' && (!force || untrained)) {
      this.notice.set(`${option.person.name} cannot take ${label}. ${option.text}.`);
      return;
    }
    const { assign } = this.plan();
    const old = assign[id];
    const same = this.slots().find((s) => s.day === slot.day && assign[s.id] === personId);
    this.setWeek((w) => {
      const next = { ...w.assign, [id]: personId };
      if (same) {
        delete next[same.id];
        if (option.state === 'swap') next[same.id] = old;
      }
      const locked = w.locked.filter((x) => x !== id && x !== same?.id);
      return { assign: next, locked: option.state === 'blocked' ? [...locked, id] : locked };
    });
    this.notice.set(
      option.state === 'swap'
        ? `${option.person.name} and ${this.nameOf(old)} swapped shifts on ${shortDay(slot.day)}`
        : `${option.person.name} works ${label}`,
    );
  }

  free(id: string) {
    const slot = this.slot(id);
    const { [id]: old, ...assign } = this.plan().assign;
    if (!old || !slot) return;
    this.setWeek((w) => ({ assign, locked: w.locked.filter((x) => x !== id) }));
    this.notice.set(`${shortDay(slot.day)} ${slot.name} ${slot.skill} is open`);
  }

  toggleLock(id: string) {
    this.setWeek((w) => ({
      ...w,
      locked: w.locked.includes(id) ? w.locked.filter((x) => x !== id) : [...w.locked, id],
    }));
  }

  clearWeek() {
    this.setWeek((w) => ({
      locked: w.locked,
      assign: Object.fromEntries(w.locked.map((id) => [id, w.assign[id]])),
    }));
  }

  editPerson(id: string, change: Partial<Person>) {
    this.commit((r) => ({
      ...r,
      people: r.people.map((p) => (p.id === id ? { ...p, ...change } : p)),
    }));
  }

  setDay(id: string, day: number, wish: Wish | null) {
    const days = { ...this.person(id)?.days };
    if (wish) days[day] = wish;
    else delete days[day];
    this.editPerson(id, { days });
  }

  addPerson() {
    const id = crypto.randomUUID();
    const person = { id, name: 'New person', skills: [], target: 36, max: 42, days: {} };
    this.commit((r) => ({ ...r, people: [...r.people, person] }));
    this.selection.set({ kind: 'person', id });
  }

  removePerson(id: string) {
    const name = this.nameOf(id);
    this.commit((r) => ({ ...r, people: r.people.filter((p) => p.id !== id) }));
    this.selection.set(null);
    this.notice.set(`${name} removed`);
  }

  startEmpty() {
    this.commit(emptyRoster);
    this.selection.set(null);
  }
  loadSample() {
    this.week.set(this.next);
    this.commit(() => sampleRoster(this.next));
    this.selection.set(null);
    void this.run('fresh');
  }

  goTo(week: number) {
    this.stop();
    this.week.set(week);
    this.selection.set(null);
    this.notice.set('');
  }

  // Planner -------------------------------------------------------------------------------------

  async run(mode: Mode) {
    const problem = untracked(this.problem);
    const current = untracked(this.plan).assign;
    const week = untracked(this.week);
    this.notice.set('');
    this.stage.set('Starting');
    let result: Result | null;
    try {
      result = await this.planner.run(
        {
          problem,
          current,
          mode,
          steps: Math.min(600_000, Math.max(200_000, problem.slots.length * 3000)),
        },
        ({ assign, stage }) => {
          if (assign) this.preview.set(assign);
          if (stage) this.stage.set(stage);
        },
      );
    } catch {
      this.notice.set('The planner stopped with an error. Your plan was not changed.');
      this.stage.set(null);
      this.preview.set(null);
      return;
    }
    // Stopped: whoever stopped it has already cleaned up, and may have started another run.
    if (!result) return;
    this.stage.set(null);
    const { assign } = result;
    if (mode !== 'explain') {
      this.setWeek((w) => ({ assign, locked: w.locked }));
      this.selection.set(null);
    }
    this.preview.set(null);
    const changes = problem.slots
      .filter((s) => mode === 'repair' && current[s.id] !== assign[s.id])
      .map((slot) => ({
        slot,
        from: this.nameOf(current[slot.id]),
        to: this.nameOf(assign[slot.id]),
      }));
    this.outcome.set({ roster: this.roster(), week, mode, result, changes });
  }

  stop() {
    if (!this.stage()) return;
    this.planner.stop();
    this.stage.set(null);
    this.preview.set(null);
  }

  applyFix(fix: Fix) {
    this.commit((r) => ({ ...r, people: r.people.map((p) => fixPerson(p, fix)) }));
    void this.run('repair');
  }
}
