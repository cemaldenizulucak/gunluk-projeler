import { useEffect, useState } from 'react';
import { msUntilMidnight, toKey, type DayKey } from '../lib/dates';

/** Today's local day key; re-renders when the clock passes midnight or the tab wakes up. */
export function useToday(): DayKey {
  const [today, setToday] = useState(() => toKey(new Date()));
  useEffect(() => {
    const refresh = () => setToday(toKey(new Date()));
    const timer = window.setTimeout(refresh, msUntilMidnight(new Date()) + 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);
  return today;
}
