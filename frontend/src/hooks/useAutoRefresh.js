import { useEffect, useRef } from 'react';

export function useAutoRefresh(callback, intervalMs = 15000, enabled = true) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return undefined;

    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        savedCallback.current();
      }
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [intervalMs, enabled]);
}
