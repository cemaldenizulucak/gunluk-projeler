import { useLayoutEffect, useRef, useState } from 'react';

/** Tracks an element's content size. Falls back to a fixed size where layout is not measured (tests). */
export function useElementSize<T extends HTMLElement>(fallback = { width: 960, height: 560 }) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ width: Math.floor(r.width), height: Math.floor(r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}
