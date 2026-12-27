import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { isIso, toDay, toIso } from '../engine/calendar';
import {
  findPath,
  LINK_TYPES,
  MAX_DAYS,
  MAX_LAG,
  patchLink,
  removeLink,
  taskById,
  type Link,
  type LinkType,
  type Task,
} from '../engine/plan';
import { isTight, moveTaskTo, type Trial } from '../engine/schedule';
import { count, explain, LINK_LABELS, longDate, shortDate, signed, workingDays } from '../format';
import { PlanStore } from '../plan-store';

/** Everything about the selected task: its dates and why, its links, and the slip test. */
@Component({
  selector: 'app-task-panel',
  templateUrl: './task-panel.html',
})
export class TaskPanel {
  readonly store = inject(PlanStore);
  readonly task = input.required<Task>();
  readonly types = LINK_TYPES;
  readonly labels = LINK_LABELS;
  readonly maxDays = MAX_DAYS;
  readonly maxLag = MAX_LAG;
  readonly count = count;
  readonly longDate = longDate;
  readonly shortDate = shortDate;
  readonly signed = signed;
  readonly workingDays = workingDays;

  private readonly taskId = computed(() => this.task().id);
  /** What is wrong with a value just typed; forgotten when another task is opened. */
  readonly error = linkedSignal<string, { field: string; text: string } | null>({
    source: this.taskId,
    computation: () => null,
  });
  readonly kind = linkedSignal<string, Trial['kind']>({
    source: this.taskId,
    computation: () => 'longer',
  });

  readonly slot = computed(() => this.store.saved().slots.get(this.taskId())!);
  readonly reason = computed(() =>
    explain(this.store.plan(), this.slot().drivers, !this.task().days),
  );
  readonly phaseNames = computed(() => [
    ...new Set(this.store.plan().tasks.flatMap((t) => t.phase || [])),
  ]);
  readonly incoming = computed(() =>
    this.store
      .plan()
      .links.filter((l) => l.to === this.taskId())
      .map((link) => ({
        link,
        name: taskById(this.store.plan(), link.from)!.name,
        tight: isTight(this.store.saved(), link),
      })),
  );
  readonly outgoing = computed(() =>
    this.store
      .plan()
      .links.filter((l) => l.from === this.taskId())
      .map((l) => taskById(this.store.plan(), l.to)!),
  );
  /** Tasks this one could wait for: not itself, not linked yet, and no loop. */
  readonly candidates = computed(() => {
    const { tasks, links } = this.store.plan();
    const linked = new Set(this.incoming().map((i) => i.link.from));
    return tasks.filter((t) => !linked.has(t.id) && !findPath(links, this.taskId(), t.id));
  });

  readonly slackText = computed(() => {
    const { slack, freeSlack } = this.slot();
    if (!slack) return 'Critical: every day this slips moves the finish.';
    if (freeSlack === slack) return `Can slip ${workingDays(slack)} and nobody notices.`;
    const own = freeSlack
      ? `After ${workingDays(freeSlack)} it pushes other tasks`
      : 'Any slip pushes other tasks';
    return `Can slip ${workingDays(slack)} before the finish moves. ${own}.`;
  });

  readonly trialDays = computed(() => this.store.trial()?.days ?? 0);
  readonly others = computed(() => this.store.moved().filter((m) => m.task.id !== this.taskId()));
  readonly verdict = computed(() => {
    const days = this.trialDays();
    if (!days) return '';
    const shift = this.store.finishShift();
    const date = longDate(this.store.shown().finishDay);
    if (!shift) return 'The finish does not move.';
    return `The finish moves by ${workingDays(shift)}, to ${date}.`;
  });

  setTrial(days: number, kind = this.kind()) {
    this.kind.set(kind);
    this.store.trial.set(days > 0 ? { id: this.taskId(), kind, days } : null);
  }

  /** Makes the slip real: a later date or a longer task. */
  applyTrial() {
    const trial = this.store.trial();
    if (!trial) return;
    const task = this.task();
    if (trial.kind === 'longer' && task.days) {
      const days = Math.min(task.days + trial.days, MAX_DAYS);
      this.store.patch(task.id, { days });
    } else {
      const day = this.store.shown().slots.get(task.id)!.startDay;
      this.store.commit(moveTaskTo(this.store.plan(), task.id, day));
    }
    this.store.message.set('The delay is now part of the plan.');
  }

  private fail(field: string, text: string) {
    this.error.set({ field, text });
  }

  setName(value: string) {
    const name = value.trim();
    if (!name) return this.fail('name', 'A task needs a name.');
    this.error.set(null);
    if (name !== this.task().name) this.store.patch(this.taskId(), { name });
  }

  setPhase(value: string) {
    if (value.trim() !== this.task().phase)
      this.store.patch(this.taskId(), { phase: value.trim() });
  }

  setDays(value: string) {
    const days = Number(value);
    if (!value.trim() || !Number.isInteger(days) || days < 0 || days > MAX_DAYS) {
      return this.fail('days', `Use whole days, 0 to ${MAX_DAYS}.`);
    }
    this.error.set(null);
    if (days !== this.task().days) this.store.patch(this.taskId(), { days });
  }

  setNotBefore(value: string) {
    if (value && !isIso(value)) return this.fail('date', 'This date cannot be used.');
    this.error.set(null);
    this.store.patch(this.taskId(), { notBefore: value || null });
  }

  setProgress(value: string) {
    this.store.patch(this.taskId(), { progress: Number(value) });
  }

  setType(link: Link, type: string) {
    this.store.commit(patchLink(this.store.plan(), link, { type: type as LinkType }));
  }

  setLag(link: Link, value: string) {
    const lag = Number(value);
    if (!value.trim() || !Number.isInteger(lag) || Math.abs(lag) > MAX_LAG) {
      return this.fail('lag', `Use whole days, −${MAX_LAG} to ${MAX_LAG}.`);
    }
    this.error.set(null);
    if (lag !== link.lag) this.store.commit(patchLink(this.store.plan(), link, { lag }));
  }

  unlink(link: Link) {
    this.store.commit(removeLink(this.store.plan(), link));
  }

  addLink(select: HTMLSelectElement) {
    if (select.value) this.store.addLink(select.value, this.taskId());
    select.value = '';
  }

  baseline() {
    const b = this.store.plan().baseline?.[this.taskId()];
    return b && b.finish !== toIso(this.slot().finishDay) ? longDate(toDay(b.finish)) : null;
  }
}
