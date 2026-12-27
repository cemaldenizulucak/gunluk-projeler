import { toIso } from './engine/calendar';
import type { Plan } from './engine/plan';
import type { Schedule } from './engine/schedule';

/** Quotes a cell, and keeps spreadsheets from running a name such as "=1+1" as a formula. */
function cell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(plan: Plan, { slots }: Schedule): string {
  const names = new Map(plan.tasks.map((t) => [t.id, t.name]));
  const head = 'Phase,Task,Working days,Start,Finish,Slack,Critical,Progress %,Waits for';
  const rows = plan.tasks.map((t) => {
    const s = slots.get(t.id)!;
    const waits = plan.links
      .filter((l) => l.to === t.id)
      .map((l) => `${names.get(l.from)} (${l.type}${l.lag ? (l.lag > 0 ? '+' : '') + l.lag : ''})`);
    return [
      t.phase,
      t.name,
      t.days,
      toIso(s.startDay),
      toIso(s.finishDay),
      s.slack,
      s.critical ? 'yes' : 'no',
      t.progress,
      waits.join('; '),
    ]
      .map(cell)
      .join(',');
  });
  return [head, ...rows].join('\r\n');
}

export function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Opening a second café" → "opening-a-second-cafe" */
export function fileName(name: string): string {
  const plain = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
}
