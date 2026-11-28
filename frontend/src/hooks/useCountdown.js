import { useEffect, useRef, useState } from 'react';

function computeRemainingSeconds(expiresAt) {
  if (!expiresAt) return 0;
  const targetMs = new Date(expiresAt).getTime();
  if (Number.isNaN(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
}

/**
 * Wall-clock countdown hook anchored to server `expiresAt` timestamp.
 * Remains accurate across page refreshes and background tab throttling.
 */
export function useCountdown(expiresAt, { active = true, onExpire } = {}) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    active ? computeRemainingSeconds(expiresAt) : 0,
  );
  const expiredNotifiedRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    expiredNotifiedRef.current = false;

    if (!active || !expiresAt) {
      setSecondsLeft(0);
      return undefined;
    }

    const sync = () => {
      const next = computeRemainingSeconds(expiresAt);
      setSecondsLeft(next);
      if (next <= 0 && !expiredNotifiedRef.current) {
        expiredNotifiedRef.current = true;
        if (typeof onExpireRef.current === 'function') {
          onExpireRef.current();
        }
      }
    };

    sync();
    const timerId = window.setInterval(sync, 500);
    window.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
    };
  }, [expiresAt, active]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return {
    secondsLeft,
    formatted,
    isExpired: Boolean(active && expiresAt && secondsLeft <= 0),
    isUrgent: Boolean(active && secondsLeft > 0 && secondsLeft <= 30),
  };
}
