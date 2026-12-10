/**
 * GitHub usernames: 1-39 characters, letters, digits and single hyphens,
 * not starting or ending with a hyphen.
 */
const USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export type UsernameCheck = { ok: true; value: string } | { ok: false; error: string };

/** Accepts a username, "@username" or a github.com profile URL. */
export function parseUsername(raw: string): UsernameCheck {
  let value = raw.trim();
  const url = value.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)/i);
  if (url?.[1]) value = url[1];
  value = value.replace(/^@/, '');
  if (!value) return { ok: false, error: 'Type a GitHub username.' };
  if (value.length > 39) return { ok: false, error: 'GitHub usernames are at most 39 characters.' };
  if (!USERNAME.test(value)) {
    return { ok: false, error: 'Use letters, numbers and single hyphens (not at the start or end).' };
  }
  return { ok: true, value };
}
