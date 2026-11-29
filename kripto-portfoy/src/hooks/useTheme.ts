import { useEffect } from 'react';
import { usePortfolio } from '../store/usePortfolio';

export function useTheme() {
  const saved = usePortfolio((s) => s.theme);
  const setTheme = usePortfolio((s) => s.setTheme);
  const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved ?? (systemDark ? 'dark' : 'light');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  return { theme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') };
}
