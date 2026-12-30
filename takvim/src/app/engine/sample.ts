import { CalEvent, Fields, single } from './events';
import { newRule, placeInMonth, Rule } from './rule';
import { DAY_MIN, monthOf, weekStart } from './time';

/** An example calendar around the current week, with one of everything the app can do. */
export function sampleEvents(today: number, zone: string): CalEvent[] {
  const monday = weekStart(today);
  const at = (
    title: string,
    cal: string,
    day: number,
    start: string,
    len: number,
    more: Partial<Fields> = {},
  ): Fields => {
    const [h, m] = start.split(':').map(Number);
    return {
      title,
      cal,
      allDay: false,
      day,
      min: h * 60 + m,
      len,
      zone,
      place: '',
      notes: '',
      ...more,
    };
  };
  const whole = (title: string, cal: string, day: number, days = 1): Fields => ({
    ...at(title, cal, day, '0:00', days * DAY_MIN),
    allDay: true,
  });
  const weekly = (days: number[], more: Partial<Rule> = {}): Rule => ({
    ...newRule('weekly', monday),
    days,
    ...more,
  });
  const month = monthOf(today);
  const back = monday - 28;

  const review = single(
    'sample-review',
    at('Design review', 'work', back + 1, '14:00', 75, { place: 'Room 2' }),
    weekly([1]),
  );
  review.skip = [monday + 15];
  review.moved = {
    [monday + 8]: { ...at('Design review', 'work', monday + 9, '11:00', 75, { place: 'Room 2' }) },
  };

  return [
    single('sample-standup', at('Standup', 'work', back, '09:30', 30), weekly([0, 1, 2, 3, 4])),
    review,
    single('sample-pair', at('Pairing with Ada', 'work', back + 1, '14:30', 90), weekly([1])),
    single(
      'sample-one',
      at('One-to-one', 'work', back + 1, '15:15', 45),
      weekly([1], { every: 2 }),
    ),
    single(
      'sample-ny',
      at('New York sync', 'travel', back + 3, '10:00', 60, {
        zone: zone === 'America/New_York' ? 'Europe/London' : 'America/New_York',
        title: zone === 'America/New_York' ? 'London sync' : 'New York sync',
        notes: 'Always at 10:00 over there. The hour here changes when their clocks do.',
      }),
      weekly([3]),
    ),
    single('sample-gym', at('Climbing', 'health', back, '18:30', 90), weekly([0, 2])),
    single('sample-dentist', at('Dentist', 'health', monday + 4, '11:00', 45)),
    single('sample-lunch', at('Lunch with Sam', 'home', monday + 2, '12:30', 60)),
    single('sample-focus', at('Writing time', 'home', back + 4, '13:00', 120), weekly([4])),
    single('sample-bus', at('Night train', 'travel', monday + 5, '22:15', 8 * 60)),
    single('sample-trip', whole('Weekend away', 'travel', monday + 5, 2)),
    single('sample-conf', whole('Conference', 'work', monday + 9, 3)),
    single('sample-rent', whole('Rent due', 'home', placeInMonth(month - 1, 'lastday', today)!), {
      ...newRule('monthly', today),
      by: 'lastday',
    }),
    single(
      'sample-payday',
      whole('Payday', 'work', placeInMonth(month - 1, 'lastweekday', monday + 4)!),
      { ...newRule('monthly', today), by: 'lastweekday' },
    ),
    single(
      'sample-birthday',
      whole("Ada's birthday", 'home', monday + 11),
      newRule('yearly', today),
    ),
  ];
}
