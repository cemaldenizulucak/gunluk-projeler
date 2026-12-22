import { useEffect, useRef, type Ref } from 'react';
import { COLS, ROWS } from '../engine/board';
import type { GameState } from '../engine/game';
import type { GameSession } from '../engine/session';
import { drawGame } from '../lib/draw';

interface Props {
  session: GameSession;
  guide: boolean;
  label: string;
  ref: Ref<HTMLCanvasElement>;
}

/** Draws straight from the session, outside React's render cycle. */
export function BoardCanvas({ session, guide, label, ref }: Props) {
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = wrapper.current?.querySelector('canvas');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let cell = 0;
    let drawn: GameState | null = null;

    const observer = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      cell = canvas.clientWidth / COLS;
      canvas.width = Math.round(cell * COLS * ratio);
      canvas.height = Math.round(cell * ROWS * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawn = null;
    });
    observer.observe(canvas);

    let id = requestAnimationFrame(function paint() {
      // States are immutable: the same reference means there is nothing new to draw.
      if (cell > 0 && drawn !== session.state) {
        drawn = session.state;
        drawGame(ctx, drawn, { cell, guide, reducedMotion: motion.matches });
      }
      id = requestAnimationFrame(paint);
    });
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
    };
  }, [session, guide]);

  return (
    <div ref={wrapper} className="h-full w-full">
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        tabIndex={-1}
        className="block h-full w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      />
    </div>
  );
}
