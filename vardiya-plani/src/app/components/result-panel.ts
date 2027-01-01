import { Component, computed, inject } from '@angular/core';
import { Slot } from '../engine/model';
import { Fix } from '../engine/plan';
import { Core, Limit } from '../engine/prove';
import { shortDay } from '../engine/time';
import { RosterStore } from '../roster-store';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the planner found: the state of the week, reasons for open shifts, and what would help. */
@Component({
  selector: 'app-result-panel',
  templateUrl: './result-panel.html',
  host: { class: 'block space-y-6' },
})
export class ResultPanel {
  protected readonly store = inject(RosterStore);
  protected readonly shortDay = shortDay;
  protected readonly plural = plural;

  protected readonly headline = computed(() => {
    const open = this.store.open().length;
    const broken = this.store.broken().size;
    if (!this.store.slots().length) return 'No shifts to fill';
    if (open === this.store.slots().length) return 'This week is not planned';
    if (open) return `${plural(open, 'shift')} open`;
    return broken ? 'Every shift is filled, but rules are broken' : 'Every shift is filled';
  });

  /** What is known about open shifts, in one sentence. */
  protected readonly verdict = computed(() => {
    const answer = this.store.answer();
    const open = this.store.open().length;
    if (!answer || !open) return '';
    const { atLeast } = answer.result;
    if (atLeast === open) return 'Proven: no plan can fill more with these people and rules.';
    if (answer.mode === 'explain' && atLeast === 0)
      return 'All of them can be filled. Use “Plan week”.';
    return atLeast
      ? `At least ${atLeast} must stay open. The others may still be possible.`
      : 'No full plan was found, but it is not proven that none exists.';
  });

  protected readonly groups = computed(
    () => this.store.answer()?.result.cores.map((c) => this.describe(c)) ?? [],
  );
  protected readonly fixes = computed(
    () => this.store.answer()?.result.fixes.map((fix) => ({ fix, text: this.fixText(fix) })) ?? [],
  );

  protected readonly balance = computed(() => {
    const rows = this.store.balance();
    // People who have no night shifts to work, such as the desk, would only make the list longer.
    const nights = Math.max(1, ...rows.map((r) => r.nights));
    const weekends = Math.max(1, ...rows.map((r) => r.weekends));
    return rows
      .filter((r) => r.nights || r.weekends)
      .map((r) => ({
        ...r,
        name: r.person.name,
        nightWidth: (r.nights / nights) * 100,
        weekendWidth: (r.weekends / weekends) * 100,
      }));
  });

  private describe(core: Core) {
    const slots = core.slots.flatMap((id) => this.store.slot(id) ?? []);
    const skills = [...new Set(slots.map((s) => s.skill))].join(' and ');
    const n = slots.length;
    const people = core.reach.map((r) => ({
      name: this.store.nameOf(r.person),
      most: r.most,
      why: r.why.map(limitText).join(', '),
    }));
    const sum = core.reach.reduce((a, r) => a + r.most, 0);
    return {
      key: core.slots[0],
      title:
        n === 1 ? 'Nobody can take this shift' : `These ${n} ${skills} shifts cannot all be filled`,
      slots: n <= 8 ? slots : [],
      range: n > 8 ? `${shortDay(slots[0].day)} to ${shortDay(slots[n - 1].day)}` : '',
      people,
      sum:
        n === 1
          ? ''
          : sum < n
            ? `That is ${sum} in total for ${n} shifts.`
            : 'Each number is for that person alone. They cannot all reach it at the same time.',
    };
  }

  private fixText(fix: Fix) {
    const name = this.store.nameOf(fix.person);
    return fix.kind === 'off'
      ? `${name} works on ${shortDay(fix.day)}`
      : `${name} may work ${fix.max} h`;
  }

  protected show(slot: Slot) {
    this.store.selection.set({ kind: 'slot', id: slot.id });
  }
}

function limitText(l: Limit): string {
  switch (l.kind) {
    case 'off':
      return `away ${l.days.map((d) => shortDay(d).slice(0, 3)).join(', ')}`;
    case 'busy':
      return 'locked elsewhere';
    case 'day':
      return 'one shift a day';
    case 'rest':
      return 'needs rest';
    case 'hours':
      return 'weekly limit';
    case 'run':
      return 'days in a row';
  }
}
