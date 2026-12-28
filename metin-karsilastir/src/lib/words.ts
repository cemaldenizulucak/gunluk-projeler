export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** "line 4" or "lines 4 to 9", counted from 1. */
export const lineRange = (from: number, to: number) => (to - from === 1 ? `line ${from + 1}` : `lines ${from + 1} to ${to}`);
