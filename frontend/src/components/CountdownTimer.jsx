import { Clock } from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';

export function CountdownTimer({
  expiresAt,
  totalSeconds = 120,
  active = true,
  onExpire,
  label = 'Seat hold expires in',
}) {
  const { secondsLeft, formatted, isExpired, isUrgent } = useCountdown(expiresAt, {
    active,
    onExpire,
  });

  if (!expiresAt) {
    return null;
  }

  const percent = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
  const boxClass = isExpired ? 'expired' : isUrgent ? 'urgent' : '';

  return (
    <div className={`countdown-box ${boxClass}`} role="timer" aria-live="off">
      <div className="countdown-top">
        <span className="countdown-label">
          <Clock size={15} />
          {isExpired ? 'Hold window elapsed — verifying with server' : label}
        </span>
        <span className="countdown-value">{isExpired ? '00:00' : formatted}</span>
      </div>
      <div className="countdown-bar-track" aria-hidden="true">
        <div className="countdown-bar-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
