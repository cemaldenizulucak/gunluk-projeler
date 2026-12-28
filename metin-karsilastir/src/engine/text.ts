export type Eol = 'LF' | 'CRLF' | 'mixed';

/** A text as the app holds it: always with \n inside, plus what the file really used. */
export interface Doc {
  name: string;
  text: string;
  eol: Eol;
}

export function detectEol(raw: string): Eol {
  const crlf = raw.match(/\r\n/g)?.length ?? 0;
  const lf = raw.match(/(?<!\r)\n/g)?.length ?? 0;
  const cr = raw.match(/\r(?!\n)/g)?.length ?? 0;
  if (cr > 0 || (crlf > 0 && lf > 0)) return 'mixed';
  return crlf > 0 ? 'CRLF' : 'LF';
}

export function toDoc(name: string, raw: string): Doc {
  return { name, text: raw.replace(/\r\n?/g, '\n'), eol: detectEol(raw) };
}

/** The text as it should be written to a file. Mixed endings are saved as LF. */
export const withEol = (text: string, eol: Eol) => (eol === 'CRLF' ? text.replace(/\n/g, '\r\n') : text);

/** Like an editor: "a\n" is the line "a" followed by an empty line. An empty text has no lines. */
export const splitLines = (text: string) => (text === '' ? [] : text.split('\n'));

export const MAX_BYTES = 20 * 1024 * 1024;

/** Reads a file's bytes as text, or explains why it can't. */
export function decode(name: string, bytes: Uint8Array): { doc: Doc; note?: string } | { error: string } {
  if (bytes.length > MAX_BYTES) return { error: `${name} is larger than 20 MB, which is too much to compare here.` };
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    return { doc: toDoc(name, new TextDecoder(bytes[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(bytes)) };
  }
  if (bytes.subarray(0, 8000).includes(0)) return { error: `${name} is not a text file.` };
  try {
    return { doc: toDoc(name, new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
  } catch {
    return {
      doc: toDoc(name, new TextDecoder('windows-1254').decode(bytes)),
      note: `${name} is not UTF-8. It was read as Windows-1254, so check the accented letters.`,
    };
  }
}
