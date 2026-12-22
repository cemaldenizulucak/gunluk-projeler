import { MODES, type Mode } from '../engine/game';
import { isReplay } from '../engine/replay';
import type { Result } from '../engine/session';
import { readJson, writeJson } from './storage';

export interface GameRecord extends Result {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
}
export type Records = Record<Mode, readonly GameRecord[]>;

const KEY = 'strata:records';
export const KEEP = 5;

export const noRecords = (): Records => ({ marathon: [], sprint: [], daily: [] });

/** Sprint is a race, so the fastest run wins; the other modes rank by score. */
export function compareRecords(a: Result, b: Result): number {
  return a.mode === 'sprint' ? a.frames - b.frames : b.score - a.score;
}

/** Returns the new table and the 1-based rank, or rank null when the run did not make it. */
export function addRecord(records: Records, record: GameRecord): { records: Records; rank: number | null } {
  const counts = record.mode === 'sprint' ? record.won : record.score > 0;
  if (!counts) return { records, rank: null };
  const list = [...records[record.mode], record].sort(compareRecords).slice(0, KEEP);
  const index = list.indexOf(record);
  if (index < 0) return { records, rank: null };
  return { records: { ...records, [record.mode]: list }, rank: index + 1 };
}

const isCount = (value: unknown): boolean => Number.isSafeInteger(value) && (value as number) >= 0;

function isRecord(value: unknown, mode: Mode): value is GameRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    r.mode === mode && typeof r.won === 'boolean' && isCount(r.score) && isCount(r.layers) && isCount(r.frames) &&
    isCount(r.bestChain) && typeof r.date === 'string' && isReplay(r.replay) && r.replay.mode === mode
  );
}

export function loadRecords(): Records {
  const raw = readJson(KEY);
  const records = noRecords();
  if (typeof raw !== 'object' || raw === null) return records;
  for (const mode of MODES) {
    const list = (raw as Record<string, unknown>)[mode];
    if (Array.isArray(list)) {
      records[mode] = list.filter((r) => isRecord(r, mode)).sort(compareRecords).slice(0, KEEP);
    }
  }
  return records;
}

export const saveRecords = (records: Records): boolean => writeJson(KEY, records);
