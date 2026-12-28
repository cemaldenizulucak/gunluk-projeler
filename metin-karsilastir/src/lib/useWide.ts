import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 768px)';

const subscribe = (changed: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', changed);
  return () => media.removeEventListener('change', changed);
};

/** Whether two columns of text fit next to each other. */
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
