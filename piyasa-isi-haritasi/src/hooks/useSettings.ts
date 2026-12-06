import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../lib/types';

export const SETTINGS_KEY = 'heatfield:settings';

export const DEFAULT_SETTINGS: Settings = {
  currency: 'usd',
  metric: 'volume',
  period: '24h',
  limit: 100,
  hideStable: true,
  theme: null,
};

/** Reads saved settings and keeps only values the app knows, so an old or edited entry cannot break it. */
export function readSettings(raw: string | null): Settings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      currency: s.currency === 'eur' || s.currency === 'try' ? s.currency : 'usd',
      metric: s.metric === 'marketCap' ? 'marketCap' : 'volume',
      period: s.period === '1h' || s.period === '7d' ? s.period : '24h',
      limit: s.limit === 25 || s.limit === 50 ? s.limit : 100,
      hideStable: typeof s.hideStable === 'boolean' ? s.hideStable : true,
      theme: s.theme === 'dark' || s.theme === 'light' ? s.theme : null,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => readSettings(localStorage.getItem(SETTINGS_KEY)));
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);
  const update = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v })), []);
  return { settings, update };
}
