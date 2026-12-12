import { z } from 'zod';
import { isDayKey } from './dates';
import { COLOR_NAMES, type Habit } from './habits';

const dayKey = z.string().refine(isDayKey, { message: 'must be a real date in YYYY-MM-DD form' });

export const habitSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  emoji: z.string().max(8).default('✅'),
  color: z.enum(COLOR_NAMES as [string, ...string[]]).default('emerald'),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  createdAt: dayKey,
  archived: z.boolean().default(false),
  done: z.array(dayKey).default([]),
});

export const backupSchema = z.object({
  app: z.literal('steady'),
  version: z.literal(1),
  exportedAt: z.string().optional(),
  habits: z.array(habitSchema).max(200),
});

export type Backup = z.infer<typeof backupSchema>;

export function makeBackup(habits: readonly Habit[], now = new Date()): Backup {
  return { app: 'steady', version: 1, exportedAt: now.toISOString(), habits: habits.map((h) => ({ ...h })) };
}

export type ImportResult = { ok: true; habits: Habit[] } | { ok: false; error: string };

/** Parses a backup file. Never throws; the error is a sentence the user can act on. */
export function parseBackup(text: string): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    const where = issue.path.length ? ` at ${issue.path.join('.')}` : '';
    if (issue.path[0] === 'app' || issue.path[0] === 'version') {
      return { ok: false, error: 'This is not a Steady backup file.' };
    }
    return { ok: false, error: `Invalid backup${where}: ${issue.message}` };
  }
  const seen = new Set<string>();
  const habits: Habit[] = [];
  for (const h of parsed.data.habits) {
    if (seen.has(h.id)) continue; // keep the first copy of a duplicated id
    seen.add(h.id);
    habits.push({
      ...h,
      color: h.color as Habit['color'],
      days: [...new Set(h.days)].sort(),
      done: [...new Set(h.done)].sort(),
    });
  }
  return { ok: true, habits };
}
