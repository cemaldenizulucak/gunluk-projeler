/** Follows one pointer until it is let go. Escape or a lost pointer cancels. Listens on the window, so the
 *  element that started the drag may be redrawn or removed on the way. */
export function followPointer(
  down: PointerEvent,
  on: {
    move: (e: PointerEvent) => void;
    end: (e: PointerEvent, moved: boolean) => void;
    cancel: () => void;
  },
): void {
  let moved = false;
  const stop = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key, true);
    document.body.style.cursor = '';
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 5) return;
    moved = true;
    on.move(e);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    stop();
    if (moved) swallowClick();
    on.end(e, moved);
  };
  const cancel = () => {
    stop();
    on.cancel();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (moved) swallowClick();
    cancel();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key, true);
}

/** The browser sends a click after a drag that ends on the same element. It must not open the event. */
function swallowClick(): void {
  const stop = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, true), 50);
}

/** Mouse and pen drag. A finger scrolls instead, and taps. */
export const canDrag = (e: PointerEvent) => e.button === 0 && e.pointerType !== 'touch';
