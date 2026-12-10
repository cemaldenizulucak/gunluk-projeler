/** Colours for common languages (own palette, tuned for contrast on light and dark). */
const COLORS: Record<string, string> = {
  TypeScript: '#3b82f6',
  JavaScript: '#eab308',
  Python: '#0ea5e9',
  Java: '#f97316',
  Go: '#06b6d4',
  Rust: '#c2410c',
  C: '#64748b',
  'C++': '#ec4899',
  'C#': '#22c55e',
  Ruby: '#dc2626',
  PHP: '#8b5cf6',
  Swift: '#fb923c',
  Kotlin: '#a855f7',
  Dart: '#14b8a6',
  HTML: '#f43f5e',
  CSS: '#6366f1',
  SCSS: '#d946ef',
  Shell: '#84cc16',
  Vue: '#10b981',
  Svelte: '#ef4444',
  'Jupyter Notebook': '#f59e0b',
  Lua: '#1d4ed8',
  Elixir: '#7c3aed',
  Haskell: '#6d28d9',
  Scala: '#be123c',
};
const FALLBACK = ['#94a3b8', '#a3a3a3', '#78716c', '#71717a', '#9ca3af'];

export function languageColor(lang: string | null): string {
  if (!lang) return '#cbd5e1';
  const known = COLORS[lang];
  if (known) return known;
  let h = 0;
  for (const ch of lang) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length]!;
}
