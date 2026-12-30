import { Occurrence } from './engine/events';
import { clock, shortDay } from './engine/format';

/** One date of an event as a sentence, for screen readers and tooltips. */
export function describeOccurrence(o: Occurrence): string {
  const when = o.allDay
    ? o.toDay > o.fromDay
      ? `${shortDay(o.fromDay)} to ${shortDay(o.toDay)}`
      : `${shortDay(o.fromDay)}, all day`
    : o.toDay > o.fromDay
      ? `${shortDay(o.fromDay)} ${clock(o.startMin)} to ${shortDay(o.toDay)} ${clock(o.endMin)}`
      : `${shortDay(o.fromDay)}, ${clock(o.startMin)} to ${clock(o.endMin)}`;
  return [
    o.title || 'Untitled',
    when,
    o.place,
    o.isMoved ? 'changed date' : o.repeats ? 'repeats' : '',
  ]
    .filter(Boolean)
    .join(', ');
}
