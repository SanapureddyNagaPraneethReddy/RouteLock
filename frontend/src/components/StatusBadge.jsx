import { ShieldCheck } from 'lucide-react';

export function StatusBadge({ status }) {
  const normalized = (status || '').toUpperCase();
  const classMap = {
    HELD: 'status-badge-held',
    CONFIRMED: 'status-badge-confirmed',
    CANCELLED: 'status-badge-cancelled',
    EXPIRED: 'status-badge-expired',
    AVAILABLE: 'status-badge-available',
    SOLDOUT: 'status-badge-soldout',
  };

  return (
    <span className={`status-badge ${classMap[normalized] || 'status-badge-expired'}`}>
      {normalized === 'SOLDOUT' ? 'Sold Out' : normalized || 'Unknown'}
    </span>
  );
}

export function BrandLogo({ toHomeLabel = false }) {
  return (
    <span className="brand-mark">
      <span className="brand-emblem" aria-hidden="true">
        <ShieldCheck size={19} />
      </span>
      <span>
        Route<span className="brand-accent">Lock</span>
        {toHomeLabel ? '' : ''}
      </span>
    </span>
  );
}
