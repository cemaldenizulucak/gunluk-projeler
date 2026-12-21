import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_SETTINGS, parseSettings, type Settings } from '../lib/settings';

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const SETTINGS_KEY = 'bandscope:settings';

export const useSettings = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(parseSettings({ ...pick(get()), ...patch })),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: SETTINGS_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => pick(s),
      // Whatever is in storage goes through the validator before it reaches the app.
      merge: (persisted, current) => ({ ...current, ...parseSettings(persisted) }),
    },
  ),
);

function pick(s: Settings): Settings {
  const { mode, palette, sensitivity, smoothing, bars, mirror, peaks, volume, muted, repeat } = s;
  return { mode, palette, sensitivity, smoothing, bars, mirror, peaks, volume, muted, repeat };
}
