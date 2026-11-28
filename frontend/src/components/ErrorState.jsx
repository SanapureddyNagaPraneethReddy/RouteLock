import { AlertTriangle, RefreshCw } from 'lucide-react';

export function ErrorState({
  title = 'Unable to load data',
  message = 'An unexpected error occurred while contacting the server.',
  onRetry,
}) {
  return (
    <div className="card state-card" role="alert">
      <div className="state-icon error" aria-hidden="true">
        <AlertTriangle size={24} />
      </div>
      <h3 className="state-title">{title}</h3>
      <p className="state-desc">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline-gold btn-sm" onClick={onRetry}>
          <RefreshCw size={15} />
          Try Again
        </button>
      )}
    </div>
  );
}
