import { useCallback, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const THEME_KEY = 'sortlab:theme';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* ignore */
  }
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}

/**
 * Plays frames 0..length-1 at `speed` steps per second.
 * Uses a fixed ~60 fps interval and advances several steps per tick at high speeds,
 * so 1000 steps/s does not mean 1000 React renders per second.
 */
export function usePlayback(length: number, speed: number) {
  const last = Math.max(0, length - 1);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const interval = Math.max(16, Math.round(1000 / speed));
    const perTick = Math.max(1, Math.round((speed * interval) / 1000));
    const id = setInterval(() => setIndex((i) => Math.min(last, i + perTick)), interval);
    return () => clearInterval(id);
  }, [playing, speed, last]);

  useEffect(() => {
    if (playing && index >= last) setPlaying(false);
  }, [playing, index, last]);

  const play = useCallback(() => {
    setIndex((i) => (i >= last ? 0 : i));
    setPlaying(true);
  }, [last]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);
  const seek = useCallback(
    (i: number) => {
      setPlaying(false);
      setIndex(Math.min(last, Math.max(0, i)));
    },
    [last],
  );
  const step = useCallback((d: number) => seek(index + d), [seek, index]);

  return { index: Math.min(index, last), last, playing, play, pause, toggle, seek, step };
}

export type Playback = ReturnType<typeof usePlayback>;

/** Space / arrows / Home / End drive playback, unless the user is typing in a form field. */
export function usePlaybackKeys(pb: Playback) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || (e.key === ' ' && t.closest('button, summary, a')))) return;
      const big = e.shiftKey ? 10 : 1;
      if (e.key === ' ' || e.key === 'k') pb.toggle();
      else if (e.key === 'ArrowRight' || e.key === 'l') pb.step(big);
      else if (e.key === 'ArrowLeft' || e.key === 'j') pb.step(-big);
      else if (e.key === 'Home') pb.seek(0);
      else if (e.key === 'End') pb.seek(pb.last);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pb]);
}
