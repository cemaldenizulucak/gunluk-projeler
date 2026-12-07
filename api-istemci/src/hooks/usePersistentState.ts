import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { ZodType } from 'zod';

/**
 * useState that is saved to localStorage. The stored value is checked with a Zod
 * schema, so old or hand-edited data falls back to the default instead of crashing.
 */
export function usePersistentState<T>(key: string, initial: T, schema: ZodType<T>): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed = schema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [key, state]);

  return [state, setState];
}
