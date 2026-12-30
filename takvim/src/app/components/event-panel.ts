import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { CalendarStore } from '../calendar-store';
import {
  allOccurrences,
  clashes,
  nextTimeShift,
  Scope,
  SeriesDate,
  seriesDates,
} from '../engine/events';
import {
  clock,
  describeRule,
  duration,
  isoDay,
  monthByLabel,
  ruleGap,
  shortDay,
  WEEKDAYS,
  zoneCity,
} from '../engine/format';
import {
  Freq,
  isLastDay,
  isLastWeekday,
  MAX_COUNT,
  MonthBy,
  newRule,
  nthInMonth,
  Rule,
} from '../engine/rule';
import { allZones, DAY_MIN, dayOf, MINUTE, toInstant, toWall, weekday, ymd } from '../engine/time';
import { Icon } from './icon';

const readDay = (text: string): number | null => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  return m && +m[1] >= 1900 && +m[1] < 2200 ? dayOf(+m[1], +m[2], +m[3]) : null;
};
const readTime = (text: string): number | null => {
  const m = /^(\d\d):(\d\d)/.exec(text);
  return m ? +m[1] * 60 + +m[2] : null;
};

@Component({
  selector: 'app-event-panel',
  imports: [Icon],
  templateUrl: './event-panel.html',
  host: { class: 'flex min-h-0 flex-col bg-surface' },
})
export class EventPanel {
  protected readonly store = inject(CalendarStore);
  private readonly titleInput = viewChild.required<ElementRef<HTMLInputElement>>('title');

  protected readonly draft = computed(() => this.store.draft()!);
  protected readonly f = computed(() => this.draft().fields);
  protected readonly rule = computed(() => this.draft().rule);
  protected readonly names = WEEKDAYS;
  protected readonly iso = isoDay;
  protected readonly time = clock;
  protected readonly short = shortDay;
  protected readonly city = zoneCity;
  protected readonly byLabel = monthByLabel;
  protected readonly maxCount = MAX_COUNT;
  protected readonly value = (e: Event) => (e.target as HTMLInputElement).value;
  protected readonly zones = computed(() => [...new Set([this.f().zone, ...allZones()])].sort());
  protected readonly scopes: { id: Scope; label: string }[] = [
    { id: 'one', label: 'This date' },
    { id: 'later', label: 'This and later' },
    { id: 'all', label: 'All' },
  ];
  protected readonly freqs: { id: Freq | ''; label: string }[] = [
    { id: '', label: 'Does not repeat' },
    { id: 'daily', label: 'Every day' },
    { id: 'weekly', label: 'Every week' },
    { id: 'monthly', label: 'Every month' },
    { id: 'yearly', label: 'Every year' },
  ];

  /** Wall time at which this date ends, in the event's own zone. */
  protected readonly end = computed(() => {
    const f = this.f();
    if (f.allDay) return { day: f.day + Math.round(f.len / DAY_MIN) - 1, min: 0 };
    return toWall(toInstant(f.day, f.min, f.zone) + f.len * MINUTE, f.zone);
  });
  /** An end before the start is shown but not taken over, so the calendar never holds it. */
  protected readonly badEnd = linkedSignal({ source: this.f, computation: () => '' });
  protected readonly length = computed(() => (this.f().allDay ? '' : duration(this.f().len)));
  protected readonly here = computed(() => {
    const f = this.f();
    if (f.allDay || f.zone === this.store.zone()) return '';
    const at = toWall(toInstant(f.day, f.min, f.zone), this.store.zone());
    return `${clock(at.min)}${at.day === f.day ? '' : ` on ${shortDay(at.day)}`} in ${zoneCity(this.store.zone())}`;
  });

  /** The series as it will be after saving. */
  protected readonly event = computed(() => {
    const d = this.draft();
    const all = this.store.preview();
    return all.find((e) => e.id === d.tailId) ?? all.find((e) => e.id === d.id) ?? null;
  });
  protected readonly summary = computed(() => {
    const e = this.event();
    return e?.rule ? describeRule(e.rule, e.day) : '';
  });
  protected readonly gap = computed(() => {
    const e = this.event();
    return e?.rule ? ruleGap(e.rule, e.day) : null;
  });
  protected readonly monthChoices = computed(() => {
    const day = this.f().day;
    const list: MonthBy[] = ['date'];
    if (nthInMonth(day) < 5) list.push('nth');
    if (isLastWeekday(day)) list.push('lastweekday');
    if (isLastDay(day)) list.push('lastday');
    return list;
  });

  protected readonly limit = linkedSignal({ source: () => this.draft().id, computation: () => 6 });
  private readonly from = computed(() => {
    const e = this.event();
    const d = this.draft();
    return e ? Math.max(e.day, Math.min(d.key, d.fields.day)) : 0;
  });
  protected readonly dates = computed(() => {
    const e = this.event();
    if (!e) return [];
    const zone = this.store.zone();
    return seriesDates(e, this.from(), this.limit(), zone).map((d) => ({
      ...d,
      clash:
        d.state === 'skipped'
          ? []
          : clashes(
              d.at,
              allOccurrences(this.store.visible(), d.at.fromDay, d.at.toDay, zone),
            ).filter((o) => o.eventId !== e.id),
    }));
  });
  protected readonly clashText = (list: { title: string }[]) =>
    `overlaps ${list[0].title || 'Untitled'}${list.length > 1 ? ` and ${list.length - 1} more` : ''}`;
  protected readonly shift = computed(() => {
    const e = this.event();
    return e ? nextTimeShift(e, this.from(), this.store.zone()) : null;
  });

  constructor() {
    afterNextRender(() => {
      if (this.draft().isNew) this.titleInput().nativeElement.focus();
    });
  }

  protected setStart(text: string): void {
    const day = readDay(text);
    if (day !== null) this.store.patchFields({ day });
  }
  protected setStartTime(text: string): void {
    const min = readTime(text);
    if (min !== null) this.store.patchFields({ min });
  }
  protected setEnd(day: number | null, min: number | null): void {
    if (day === null || min === null) return;
    const f = this.f();
    if (f.allDay) {
      if (day < f.day) return this.badEnd.set('The end is before the start.');
      this.badEnd.set('');
      return this.store.patchFields({ len: (day - f.day + 1) * DAY_MIN });
    }
    let len = (toInstant(day, min, f.zone) - toInstant(f.day, f.min, f.zone)) / MINUTE;
    // Only the hour was changed to an earlier one: the event runs past midnight.
    if (len < 0 && day === f.day) len += DAY_MIN;
    if (len < 0) return this.badEnd.set('The end is before the start.');
    this.badEnd.set('');
    this.store.patchFields({ len });
  }
  protected readDay = readDay;
  protected readTime = readTime;

  protected setAllDay(allDay: boolean): void {
    const f = this.f();
    this.store.patchFields(
      allDay
        ? { allDay, min: 0, len: Math.max(1, Math.ceil(f.len / DAY_MIN)) * DAY_MIN }
        : { allDay, min: 540, len: 60 },
    );
  }

  protected setFreq(freq: string): void {
    this.store.setRule(freq ? newRule(freq as Freq, this.f().day) : null);
  }
  protected patchRule(patch: Partial<Rule>): void {
    const rule = this.rule();
    if (rule) this.store.setRule({ ...rule, ...patch });
  }
  protected setEvery(e: Event): void {
    const input = e.target as HTMLInputElement;
    const n = Math.round(Number(input.value));
    if (n >= 1 && n <= 99) this.patchRule({ every: n });
    else input.value = String(this.rule()?.every ?? 1);
  }
  protected toggleDay(i: number): void {
    const days = new Set(this.rule()!.days);
    if (!days.delete(i)) days.add(i);
    if (days.size) this.patchRule({ days: [...days].sort((a, b) => a - b) });
  }
  protected readonly ends = computed(() =>
    this.rule()?.count != null ? 'count' : this.rule()?.until != null ? 'until' : 'never',
  );
  protected setEnds(kind: string): void {
    const day = this.f().day;
    const { y, m, d } = ymd(day);
    this.patchRule({
      count: kind === 'count' ? 10 : null,
      until: kind === 'until' ? dayOf(y, m + 3, d) : null,
    });
  }
  protected setCount(e: Event): void {
    const input = e.target as HTMLInputElement;
    const n = Math.round(Number(input.value));
    if (n >= 1 && n <= MAX_COUNT) this.patchRule({ count: n });
    else input.value = String(this.rule()?.count ?? 1);
  }
  protected setUntil(text: string): void {
    const day = readDay(text);
    if (day !== null) this.patchRule({ until: Math.max(day, this.f().day) });
  }

  protected readonly deleteLabel = computed(() => {
    const d = this.draft();
    if (!d.beforeRule || d.scope === 'all') return d.beforeRule ? 'Delete all dates' : 'Delete';
    return d.scope === 'one' ? 'Delete this date' : 'Delete this and later';
  });
  protected isSelf(d: SeriesDate): boolean {
    return d.key === this.draft().key;
  }
  protected readonly wd = weekday;
}
