import { useEffect } from 'react';
import type { GameSession } from '../engine/session';

/** Drives the session from requestAnimationFrame and pauses when the player looks away. */
export function useGameLoop(session: GameSession): void {
  useEffect(() => {
    let last = performance.now();
    let id = requestAnimationFrame(function loop(now) {
      session.advance(Math.max(0, now - last));
      last = now;
      id = requestAnimationFrame(loop);
    });
    const pause = () => session.pause();
    const onVisibility = () => {
      if (document.hidden) session.pause();
    };
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session]);
}
