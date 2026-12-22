import { emptyBoard } from '../engine/board';
import type { Mode } from '../engine/game';
import { gameWith } from '../test/helpers';
import { challengeLink, parseChallenge, randomSeed } from './challenge';
import { DEMO_REPLAY } from './demo';
import { drawGame } from './draw';
import { dayKey, formatDay, formatFrames, shareText } from './format';
import { addRecord, KEEP, loadRecords, noRecords, saveRecords, type GameRecord } from './records';
import { loadSettings } from './settings';

const record = (mode: Mode, score: number, frames = 600, won = mode === 'sprint'): GameRecord => ({
  mode, won, score, frames, layers: 3, bestChain: 1, date: '2026-12-22', replay: { ...DEMO_REPLAY, mode },
});

describe('records', () => {
  it('ranks by score and keeps five', () => {
    let records = noRecords();
    for (const score of [10, 50, 30, 20, 40]) ({ records } = addRecord(records, record('marathon', score)));
    expect(records.marathon.map((r) => r.score)).toEqual([50, 40, 30, 20, 10]);
    const better = addRecord(records, record('marathon', 45));
    expect(better.rank).toBe(2);
    expect(better.records.marathon).toHaveLength(KEEP);
    expect(addRecord(records, record('marathon', 5))).toEqual({ records, rank: null });
  });
  it('ranks sprints by time and ignores unfinished ones', () => {
    const { records } = addRecord(noRecords(), record('sprint', 900, 5000));
    expect(addRecord(records, record('sprint', 100, 4000)).rank).toBe(1);
    expect(addRecord(records, record('sprint', 9999, 100, false)).rank).toBeNull();
  });
  it('drops corrupted entries on load', () => {
    const good = record('marathon', 10);
    saveRecords({ ...noRecords(), marathon: [good, { ...good, score: -1 }, { ...good, replay: { ...good.replay, inputs: '<' } }] });
    expect(loadRecords().marathon).toEqual([good]);
    localStorage.setItem('strata:records', '{oops');
    expect(loadRecords()).toEqual(noRecords());
  });
});

describe('challenge links', () => {
  it('round-trips', () => {
    const link = challengeLink({ mode: 'sprint', seed: 'abc1' }, 'https://example.com/strata/#old');
    expect(link).toBe('https://example.com/strata/#mode=sprint&seed=abc1');
    expect(parseChallenge(new URL(link).hash)).toEqual({ mode: 'sprint', seed: 'abc1' });
    expect(parseChallenge(`#mode=marathon&seed=${randomSeed()}`)).not.toBeNull();
  });
  it.each(['', '#mode=sprint', '#mode=toString&seed=a', '#mode=daily&seed=<b>'])('rejects "%s"', (hash) => {
    expect(parseChallenge(hash)).toBeNull();
  });
});

describe('format and settings', () => {
  it('formats exact times and local days', () => {
    expect(formatFrames(3915)).toBe('1:05.25');
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDay('2026-01-05')).toBe('Jan 5');
  });
  it('writes a share text per mode', () => {
    expect(shareText(record('marathon', 12345), 'L')).toBe('Strata Marathon: 12,345 points, 3 layers\nL');
    expect(shareText({ ...record('marathon', 1), bestChain: 3 }, 'L')).toContain(', best chain ×3');
    expect(shareText(record('sprint', 1, 3915), 'L')).toContain('3 layers in 1:05.25');
  });
  it('falls back field by field on bad settings', () => {
    localStorage.setItem('strata:settings', '{"theme":"pink","guide":false,"sound":1}');
    expect(loadSettings()).toEqual({ theme: 'light', guide: false, sound: true });
  });
});

describe('drawGame', () => {
  const fakeContext = () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key: string) =>
        key in target ? target[key] : (...args: unknown[]) => {
          calls.push(key === 'fillText' ? `fillText:${String(args[0])}` : key);
          return { addColorStop: () => {} };
        },
    });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  };
  const options = { cell: 20, guide: true, reducedMotion: false };

  it('draws one rock per cell and the landing guide only when it is on', () => {
    const state = gameWith(emptyBoard(), [[1, 1]], 3);
    const on = fakeContext();
    drawGame(on.ctx, state, options);
    expect(on.calls.filter((c) => c === 'roundRect')).toHaveLength(2);
    expect(on.calls.filter((c) => c === 'strokeRect')).toHaveLength(2);
    const off = fakeContext();
    drawGame(off.ctx, state, { ...options, guide: false });
    expect(off.calls).not.toContain('strokeRect');
  });
  it('labels chains', () => {
    const { ctx, calls } = fakeContext();
    drawGame(ctx, gameWith(emptyBoard(), [[1]], 0, { piece: null, phase: 'clearing', timer: 5, clearing: [17], chain: 3 }), options);
    expect(calls).toContain('fillText:Chain ×3');
  });
});
