import { useEffect, type Dispatch } from 'react';
import type { Action } from '../lib/game';

/** Ticks the game clock once a second while `running`, and pauses the game when the tab is hidden. */
export function useTimer(running: boolean, dispatch: Dispatch<Action>) {
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      dispatch({ type: 'tick', ms: now - last });
      last = now;
    }, 1000);
    return () => clearInterval(id);
  }, [running, dispatch]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') dispatch({ type: 'pause', paused: true });
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [dispatch]);
}
