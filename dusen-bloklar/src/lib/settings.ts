import { readJson, writeJson } from './storage';

export interface Settings {
  theme: 'light' | 'dark';
  guide: boolean;
  sound: boolean;
}

const KEY = 'strata:settings';

export function loadSettings(): Settings {
  const raw = readJson(KEY);
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const systemTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  return {
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : systemTheme,
    guide: typeof s.guide === 'boolean' ? s.guide : true,
    sound: typeof s.sound === 'boolean' ? s.sound : true,
  };
}

export const saveSettings = (settings: Settings): boolean => writeJson(KEY, settings);
