import { toIso, weekday } from './calendar';
import { emptyPlan, type LinkType, type Plan } from './plan';
import { schedule, takeBaseline } from './schedule';

type Row = [id: string, phase: string, name: string, days: number, waitsFor: string];

/** "permit" waits for permit to finish; "fit:SS+3" starts 3 days after fit starts. */
const ROWS: Row[] = [
  ['lease', 'Space', 'Sign the lease', 3, ''],
  ['survey', 'Space', 'Measure the rooms', 2, 'lease'],
  ['layout', 'Space', 'Draw the floor plan', 6, 'survey'],
  ['permit', 'Space', 'Building permit', 15, 'layout'],
  ['order', 'Build', 'Order the espresso machine', 2, 'layout'],
  ['deliver', 'Build', 'Machine delivery', 20, 'order'],
  ['pipes', 'Build', 'Plumbing', 5, 'permit'],
  ['wiring', 'Build', 'Wiring and lights', 6, 'pipes:SS+2'],
  ['counter', 'Build', 'Build the counter', 8, 'pipes wiring'],
  ['paint', 'Build', 'Paint and floor', 4, 'wiring'],
  ['install', 'Build', 'Install the machine', 2, 'deliver counter'],
  ['ready', 'Build', 'Room ready', 0, 'install paint'],
  ['hire', 'Team', 'Hire three baristas', 15, 'layout'],
  ['menu', 'Team', 'Menu and suppliers', 8, 'layout'],
  ['train', 'Team', 'Train on the new machine', 5, 'hire install'],
  ['sign', 'Opening', 'Shop sign', 7, 'permit'],
  ['inspect', 'Opening', 'Food safety inspection', 1, 'ready+2'],
  ['trial', 'Opening', 'Trial evening for friends', 1, 'train inspect menu'],
  ['open', 'Opening', 'Opening day', 0, 'trial+1 sign'],
];

/** An invented plan that is already under way on the given day. */
export function samplePlan(today: number): Plan {
  const start = today - weekday(today) - 21;
  const plan: Plan = {
    ...emptyPlan(toIso(start)),
    name: 'Opening a second café',
    sample: true,
    holidays: [{ from: toIso(start + 46), to: toIso(start + 49), name: 'Long weekend' }],
  };
  for (const [id, phase, name, days, waitsFor] of ROWS) {
    plan.tasks.push({ id, phase, name, days, notBefore: null, progress: 0 });
    for (const word of waitsFor.split(' ').filter(Boolean)) {
      const [, from, type, lag] = /^(\w+?)(?::(\w\w))?([+-]\d+)?$/.exec(word)!;
      plan.links.push({
        from,
        to: id,
        type: (type as LinkType | undefined) ?? 'FS',
        lag: Number(lag ?? 0),
      });
    }
  }
  const first = schedule(plan);
  plan.target = toIso(first.calendar.dayAt(first.calendar.indexOf(first.finishDay) + 3));
  for (const task of plan.tasks) {
    const { startDay, finishDay } = first.slots.get(task.id)!;
    const done = (today - startDay) / (finishDay + 1 - startDay);
    task.progress = Math.round(Math.min(Math.max(done, 0), 1) * 10) * 10;
  }
  return takeBaseline(plan);
}
