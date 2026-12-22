import { FPS, type Mode } from '../engine/game';
import type { Result } from '../engine/session';

export const MODE_INFO: Record<Mode, { name: string; hint: string }> = {
  marathon: { name: 'Marathon', hint: 'Dig as deep as you can. The rocks fall faster every 8 layers.' },
  sprint: { name: 'Sprint', hint: 'Clear 30 layers as fast as you can. The speed stays the same.' },
  daily: { name: 'Daily', hint: 'One seed per day: everyone gets the same rocks in the same order.' },
};

export const formatScore = (n: number): string => n.toLocaleString('en-US');

export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Exact run time from the frame count: "1:05.25". */
export function formatFrames(frames: number): string {
  const hundredths = Math.round((frames * 100) / FPS);
  return `${formatClock(Math.floor(hundredths / 100))}.${String(hundredths % 100).padStart(2, '0')}`;
}

export function dayKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** "2026-12-22" → "Dec 22". Built from parts, because parsing the string would read it as UTC. */
export function formatDay(key: string): string {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

export function shareText(result: Result, link: string): string {
  const { name } = MODE_INFO[result.mode];
  const day = result.mode === 'daily' ? ` ${result.replay.seed}` : '';
  const headline =
    result.mode === 'sprint'
      ? `${plural(result.layers, 'layer')} in ${formatFrames(result.frames)}`
      : `${formatScore(result.score)} points, ${plural(result.layers, 'layer')}`;
  const chain = result.bestChain > 1 ? `, best chain ×${result.bestChain}` : '';
  return `Strata ${name}${day}: ${headline}${chain}\n${link}`;
}
