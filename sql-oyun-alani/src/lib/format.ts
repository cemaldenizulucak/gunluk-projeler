import type { SqlValue } from '../engine/types';

const count = new Intl.NumberFormat('en-US');

export const formatCount = (n: number) => count.format(n);
export const plural = (n: number, word: string) => `${formatCount(n)} ${word}${n === 1 ? '' : 's'}`;

export function formatMs(ms: number): string {
  if (ms < 1) return '<1 ms';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function formatValue(value: SqlValue): string {
  if (value === null) return 'NULL';
  if (value instanceof Uint8Array) return `x'${hex(value.subarray(0, 16))}${value.length > 16 ? '…' : ''}' (${plural(value.length, 'byte')})`;
  return String(value);
}

const plain = (value: SqlValue) => (value === null ? '' : value instanceof Uint8Array ? hex(value) : String(value));

export function toCsv(columns: string[], rows: SqlValue[][]): string {
  const escape = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
  return [columns, ...rows.map((row) => row.map(plain))].map((row) => row.map(escape).join(',')).join('\r\n') + '\r\n';
}

/** Tab-separated text pastes straight into cells in Excel and Google Sheets. */
export function toTsv(columns: string[], rows: SqlValue[][]): string {
  const clean = (text: string) => text.replace(/[\t\r\n]+/g, ' ');
  return [columns, ...rows.map((row) => row.map(plain))].map((row) => row.map(clean).join('\t')).join('\n');
}

export function toJson(columns: string[], rows: SqlValue[][]): string {
  // Two columns can share a name in SQL but not in a JSON object.
  const seen = new Map<string, number>();
  const keys = columns.map((name) => {
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n === 1 ? name : `${name}_${n}`;
  });
  const json = (value: SqlValue) => (typeof value === 'bigint' ? String(value) : value instanceof Uint8Array ? hex(value) : value);
  return JSON.stringify(rows.map((row) => Object.fromEntries(keys.map((key, i) => [key, json(row[i]!)]))), null, 2);
}

export function download(name: string, content: string | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Excel on Turkish Windows still writes CSV in windows-1254; everything else is UTF-8. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1254').decode(bytes);
  }
}
