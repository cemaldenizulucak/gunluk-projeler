import {
  afterNextRender, Component, computed, ElementRef, inject, output, signal, viewChild,
} from '@angular/core'; // prettier-ignore
import { Need, Shift } from '../engine/model';
import { clock, DAY, hours, parseClock, WEEKDAYS } from '../engine/time';
import { RosterStore } from '../roster-store';
import { Icon } from './icon';

/** Shifts, staffing and rules. Works on a copy, so that closing it changes nothing. */
@Component({
  selector: 'app-setup-dialog',
  imports: [Icon],
  templateUrl: './setup-dialog.html',
})
export class SetupDialog {
  private readonly store = inject(RosterStore);
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly weekdays = WEEKDAYS;
  protected readonly clock = clock;
  protected readonly hours = hours;

  protected readonly name = signal(this.store.roster().name);
  protected readonly rest = signal(this.store.roster().rules.rest);
  protected readonly run = signal(this.store.roster().rules.run);
  protected readonly skills = signal(this.store.roster().skills);
  protected readonly shifts = signal(this.store.roster().shifts);
  protected readonly newSkill = signal('');

  protected readonly error = computed(() => {
    if (!this.name().trim()) return 'The team needs a name.';
    if (!(this.rest() >= 0 && this.rest() <= 24)) return 'Rest must be between 0 and 24 hours.';
    if (!(Number.isInteger(this.run()) && this.run() >= 1 && this.run() <= 14))
      return 'Days in a row must be between 1 and 14.';
    for (const s of this.shifts()) {
      if (!s.name.trim()) return 'Every shift needs a name.';
      if (s.needs.some((n) => n.count.some((c) => !Number.isInteger(c) || c < 0 || c > 20)))
        return `${s.name}: use whole numbers from 0 to 20.`;
    }
    return '';
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected close() {
    this.dialog().nativeElement.close();
  }

  protected save() {
    if (this.error()) return;
    const change = {
      name: this.name().trim(),
      skills: this.skills(),
      shifts: this.shifts(),
      rules: { rest: this.rest(), run: this.run() },
    };
    this.store.commit((r) => ({
      ...r,
      ...change,
      people: r.people.map((p) => ({
        ...p,
        skills: p.skills.filter((s) => change.skills.includes(s)),
      })),
    }));
    this.close();
  }

  protected text = (e: Event) => (e.target as HTMLInputElement).value;
  protected number = (e: Event) => (e.target as HTMLInputElement).valueAsNumber;

  protected editShift(i: number, change: Partial<Shift>) {
    this.shifts.update((all) => all.map((s, j) => (j === i ? { ...s, ...change } : s)));
  }

  protected setTime(i: number, event: Event, side: 'start' | 'end') {
    const input = event.target as HTMLInputElement;
    const shift = this.shifts()[i];
    const at = parseClock(input.value);
    if (at === null) {
      input.value = clock(shift[side]);
      return;
    }
    const start = side === 'start' ? at : shift.start;
    const end = side === 'end' ? at : shift.end % DAY;
    // An end at or before the start is on the next day.
    this.editShift(i, { start, end: end <= start ? end + DAY : end });
  }

  protected editNeed(i: number, k: number, change: Partial<Need>) {
    const needs = this.shifts()[i].needs.map((n, j) => (j === k ? { ...n, ...change } : n));
    this.editShift(i, { needs });
  }
  protected setCount(i: number, k: number, d: number, value: number) {
    const count = this.shifts()[i].needs[k].count.map((c, j) => (j === d ? value : c));
    this.editNeed(i, k, { count });
  }
  /** Skills this shift does not ask for yet. */
  protected unused(i: number) {
    return this.skills().filter((s) => !this.shifts()[i].needs.some((n) => n.skill === s));
  }
  protected addNeed(i: number, event: Event) {
    const select = event.target as HTMLSelectElement;
    const need = { skill: select.value, count: Array<number>(7).fill(1) };
    this.editShift(i, { needs: [...this.shifts()[i].needs, need] });
    select.value = '';
  }
  protected removeNeed(i: number, k: number) {
    this.editShift(i, { needs: this.shifts()[i].needs.filter((_, j) => j !== k) });
  }
  protected addShift() {
    const shift = { id: crypto.randomUUID(), name: 'New shift', start: 540, end: 1020, needs: [] };
    this.shifts.update((all) => [...all, shift]);
  }
  protected removeShift(i: number) {
    this.shifts.update((all) => all.filter((_, j) => j !== i));
  }

  protected addSkill(event: Event) {
    event.preventDefault();
    // Slashes separate the parts of a slot id.
    const name = this.newSkill().trim().replaceAll('/', ' ');
    if (!name || this.skills().includes(name)) return;
    this.skills.update((all) => [...all, name]);
    this.newSkill.set('');
  }
  protected removeSkill(name: string) {
    this.skills.update((all) => all.filter((s) => s !== name));
    this.shifts.update((all) =>
      all.map((s) => ({ ...s, needs: s.needs.filter((n) => n.skill !== name) })),
    );
  }

  protected startEmpty() {
    this.store.startEmpty();
    this.close();
  }
  protected loadSample() {
    this.store.loadSample();
    this.close();
  }
}
