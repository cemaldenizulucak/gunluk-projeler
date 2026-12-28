import type { Saved } from './store';

const KEY = 'counterpart:work';

/** Browsers allow about 5 million characters per site. */
const MAX_SAVED = 2_000_000;

const isDoc = (value: unknown) => {
  const doc = value as Saved['old'] | undefined;
  return typeof doc?.name === 'string' && typeof doc.text === 'string' && ['LF', 'CRLF', 'mixed'].includes(doc.eol);
};

export function load(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (!saved || !isDoc(saved.old) || !isDoc(saved.new)) return null;
    return {
      old: saved.old,
      new: saved.new,
      options: { ignoreSpaces: saved.options?.ignoreSpaces === true, ignoreCase: saved.options?.ignoreCase === true },
      choices: Object.fromEntries(Object.entries(saved.choices ?? {}).filter(([, c]) => ['old', 'new', 'both'].includes(c))),
    };
  } catch {
    return null;
  }
}

/** Returns false when the texts are too large to keep. */
export function save({ old, new: after, options, choices }: Saved): boolean {
  try {
    if (old.text.length + after.text.length > MAX_SAVED) throw new Error('too large');
    localStorage.setItem(KEY, JSON.stringify({ old, new: after, options, choices }));
    return true;
  } catch {
    // An older pair of texts would be confusing on the next visit.
    try { localStorage.removeItem(KEY); } catch { /* storage is blocked */ }
    return false;
  }
}
