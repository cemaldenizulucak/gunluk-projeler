const KEY = 'gh-profile:recent';
const MAX = 6;

export function loadRecent(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Moves the login to the front (case-insensitive de-duplication) and keeps the newest MAX. */
export function addRecent(login: string, list = loadRecent()): string[] {
  const next = [login, ...list.filter((l) => l.toLowerCase() !== login.toLowerCase())].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function removeRecent(login: string, list = loadRecent()): string[] {
  const next = list.filter((l) => l.toLowerCase() !== login.toLowerCase());
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function clearRecent(): void {
  localStorage.removeItem(KEY);
}
