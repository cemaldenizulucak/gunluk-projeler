import { useEffect } from 'react';
import { SPEED_STEPS, useLab } from '../lib/store';

/** Drives the search animation with requestAnimationFrame while the status is "running". */
export function useAnimation() {
  const status = useLab((s) => s.status);
  const speed = useLab((s) => s.speed);

  useEffect(() => {
    if (status !== 'running') return;
    let id = 0;
    const loop = () => {
      useLab.getState().tick(SPEED_STEPS[speed]);
      if (useLab.getState().status === 'running') id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [status, speed]);
}
