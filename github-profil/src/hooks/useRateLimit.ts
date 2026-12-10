import { useEffect, useState } from 'react';
import { onRateLimit } from '../lib/github';
import type { RateLimit } from '../lib/types';

export function useRateLimit(): RateLimit | null {
  const [rl, setRl] = useState<RateLimit | null>(null);
  useEffect(() => onRateLimit(setRl), []);
  return rl;
}
