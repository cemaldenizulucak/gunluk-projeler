import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastState {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

export function useToast(timeoutMs = 5000) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dismiss = useCallback(() => setToast(null), []);
  const show = useCallback(
    (message: string, action?: ToastState['action']) => {
      clearTimeout(timer.current);
      setToast({ id: Date.now(), message, action });
      timer.current = setTimeout(dismiss, timeoutMs);
    },
    [dismiss, timeoutMs],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, show, dismiss };
}
