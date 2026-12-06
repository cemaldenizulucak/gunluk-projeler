import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readSettings } from './useSettings';

describe('readSettings', () => {
  it('falls back to defaults for missing or broken data', () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('not json')).toEqual(DEFAULT_SETTINGS);
  });
  it('keeps valid values and drops unknown ones', () => {
    const s = readSettings(JSON.stringify({ currency: 'try', metric: 'marketCap', period: '7d', limit: 7, hideStable: false, theme: 'neon' }));
    expect(s).toEqual({ ...DEFAULT_SETTINGS, currency: 'try', metric: 'marketCap', period: '7d', hideStable: false });
  });
});
