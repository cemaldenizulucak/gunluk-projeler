import type { Variable } from './types';

const VAR_RE = /\{\{\s*([\w.-]+)\s*\}\}/g;

export interface Interpolated {
  result: string;
  /** Names used in the text that have no value defined. */
  missing: string[];
}

/** Replaces `{{name}}` with the variable's value. Unknown names are left as they are and reported. */
export function interpolate(text: string, vars: Variable[]): Interpolated {
  const map = new Map<string, string>();
  for (const v of vars) if (v.key.trim()) map.set(v.key.trim(), v.value);
  const missing = new Set<string>();
  const result = text.replace(VAR_RE, (whole, name: string) => {
    const value = map.get(name);
    if (value === undefined) {
      missing.add(name);
      return whole;
    }
    return value;
  });
  return { result, missing: [...missing] };
}

/** Names of all `{{variables}}` used in a text, in order of first use. */
export function usedVariables(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(VAR_RE)) names.add(m[1]!);
  return [...names];
}

export const VARIABLE_PATTERN = VAR_RE;
