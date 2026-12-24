import { DB_IDS, type DbId } from '../data/databases';

/** The query travels in the part after #, which browsers never send to a server. */
export function encodeShare(db: DbId, sql: string): string {
  const bytes = new TextEncoder().encode(sql);
  const base64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
  return `#db=${db}&q=${base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

export function decodeShare(hash: string): { db: DbId; sql: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const db = DB_IDS.find((id) => id === params.get('db'));
  const query = params.get('q');
  if (!db || !query) return null;
  try {
    const binary = atob(query.replaceAll('-', '+').replaceAll('_', '/'));
    const sql = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)));
    return { db, sql };
  } catch {
    return null;
  }
}
