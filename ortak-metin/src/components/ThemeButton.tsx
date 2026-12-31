import { useState } from 'react';
import { Icon } from './Icon';

export function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark);
    try {
      localStorage.setItem('meanwhile:theme', dark ? 'light' : 'dark');
    } catch {
      // Private windows may refuse storage. The theme then lasts until the page closes.
    }
    setDark(!dark);
  };
  return (
    <button className="btn btn-quiet btn-icon" onClick={toggle} aria-label={dark ? 'Light theme' : 'Dark theme'}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

export const Logo = () => (
  <span className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
    <svg viewBox="0 0 26 18" className="h-[18px] w-[26px]" aria-hidden>
      <path d="M0 0h12v6H0zM0 11h8v6H0z" fill="var(--ada)" />
      <path d="M14 0h12v6H14zM18 11h8v6h-8z" fill="var(--ben)" />
    </svg>
    Meanwhile
  </span>
);
