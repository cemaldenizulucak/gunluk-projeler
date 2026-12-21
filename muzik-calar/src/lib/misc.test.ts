import { formatDb, formatTime, isAudioFile, spokenTime, trackName } from './format';
import { colorAt, getPalette } from './palettes';
import { DEFAULT_SETTINGS, parseSettings } from './settings';
import { DEMO_BPM, renderDemo } from './synth';

describe('format', () => {
  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(75.9)).toBe('1:15');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatTime(-4)).toBe('0:00');
    expect(spokenTime(75)).toBe('1 minute 15 seconds');
    expect(spokenTime(1)).toBe('1 second');
  });

  it('formats dB', () => {
    expect(formatDb(-3.014)).toBe('−3.0 dB');
    expect(formatDb(-Infinity)).toBe('−∞ dB');
  });

  it('recognises audio files by MIME type or extension', () => {
    expect(isAudioFile({ name: 'a.bin', type: 'audio/mpeg' })).toBe(true);
    expect(isAudioFile({ name: 'song.FLAC', type: '' })).toBe(true);
    expect(isAudioFile({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
    expect(isAudioFile({ name: 'notes.txt', type: '' })).toBe(false);
  });

  it('turns file names into track names', () => {
    expect(trackName('01_my_song.final.mp3')).toBe('01 my song.final');
    expect(trackName('.mp3')).toBe('Untitled');
  });
});

describe('palettes', () => {
  it('interpolates between stops and clamps', () => {
    expect(colorAt(['#000000', '#ffffff'], 0.5)).toBe('rgb(128 128 128)');
    expect(colorAt(['#ff0000', '#00ff00', '#0000ff'], 1)).toBe('rgb(0 0 255)');
    expect(colorAt(['#ff0000', '#00ff00'], 7)).toBe('rgb(0 255 0)');
    expect(colorAt(['#abc'], 0.3)).toBe('rgb(170 187 204)');
  });

  it('falls back to the first palette', () => {
    expect(getPalette('nope' as never).id).toBe('aurora');
  });
});

describe('parseSettings', () => {
  it('returns defaults for garbage', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values, clamps numbers and rejects unknown enums', () => {
    const s = parseSettings({ mode: 'radial', palette: 'neon', sensitivity: 9, smoothing: -1, bars: 50, mirror: true, volume: 0.3, repeat: 'one' });
    expect(s).toMatchObject({ mode: 'radial', palette: 'aurora', sensitivity: 2, smoothing: 0, bars: 64, mirror: true, volume: 0.3, repeat: 'one' });
  });
});

describe('renderDemo', () => {
  const [l, r] = renderDemo({ sampleRate: 8000, bars: 4 });

  it('has the expected length and stays below full scale', () => {
    const seconds = (4 * 4 * 60) / DEMO_BPM + 0.5;
    expect(l.length).toBe(r.length);
    expect(l.length / 8000).toBeCloseTo(seconds, 1);
    let peak = 0;
    for (let i = 0; i < l.length; i++) peak = Math.max(peak, Math.abs(l[i]!), Math.abs(r[i]!));
    expect(peak).toBeLessThanOrEqual(0.9);
    expect(peak).toBeGreaterThan(0.5);
  });

  it('is deterministic and stereo', () => {
    const [l2] = renderDemo({ sampleRate: 8000, bars: 4 });
    expect(l2).toEqual(l);
    let diff = 0;
    for (let i = 0; i < l.length; i++) diff += Math.abs(l[i]! - r[i]!);
    expect(diff).toBeGreaterThan(1);
  });
});
