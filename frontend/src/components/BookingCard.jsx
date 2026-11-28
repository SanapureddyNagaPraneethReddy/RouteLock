import { ArrowRight, CheckCircle2, MapPin, XCircle } from 'lucide-react';
import { formatBookingRef, formatDateTime, formatPriceCents } from '../utils/formatters';
import { CountdownTimer } from './CountdownTimer';
import { StatusBadge } from './StatusBadge';

export function BookingCard({
  reservation,
  isBusy = false,
  onConfirm,
  onCancel,
  onExpire,
  onViewConfirmation,
}) {
  const status = (reservation.status || '').toUpperCase();
  const isHeld = status === 'HELD';
  const isConfirmed = status === 'CONFIRMED';
  const canCancel = isHeld || isConfirmed;
  const totalPriceCents = (reservation.trip?.price_cents ?? 0) * reservation.quantity;

  const statusClass = `status-${status.toLowerCase()}`;

  return (
    <article className={`card booking-card ${statusClass}`}>
      <div className="booking-card-top">
        <div>
          <div className="booking-ref">{formatBookingRef(reservation.id)}</div>
          <h3 className="font-display" style={{ fontSize: 21, marginTop: 4 }}>
            {reservation.trip?.title || `Trip #${reservation.trip_id}`}
          </h3>
          {reservation.trip && (
            <div className="trip-route-line" style={{ marginTop: 4 }}>
              <MapPin size={14} style={{ color: 'var(--gold-primary)' }} />
              <span>{reservation.trip.origin}</span>
              <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              <span>{reservation.trip.destination}</span>
            </div>
          )}
        </div>

        <StatusBadge status={status} />
      </div>

      <div className="booking-details-grid">
        <div>
          <div className="booking-detail-label">Seats Reserved</div>
          <div className="booking-detail-value">
            {reservation.quantity} {reservation.quantity === 1 ? 'seat' : 'seats'}
          </div>
        </div>
        <div>
          <div className="booking-detail-label">Total Fare</div>
          <div className="booking-detail-value" style={{ color: 'var(--gold-champagne)' }}>
            {formatPriceCents(totalPriceCents)}
          </div>
        </div>
        <div>
          <div className="booking-detail-label">Departure</div>
          <div className="booking-detail-value">
            {reservation.trip ? formatDateTime(reservation.trip.departure_time) : '—'}
          </div>
        </div>
        <div>
          <div className="booking-detail-label">
            {isConfirmed ? 'Confirmed At' : status === 'CANCELLED' ? 'Cancelled At' : 'Created At'}
          </div>
          <div className="booking-detail-value">
            {formatDateTime(
              isConfirmed
                ? reservation.confirmed_at
                : status === 'CANCELLED'
                  ? reservation.cancelled_at
                  : reservation.created_at,
            )}
          </div>
        </div>
      </div>

      {isHeld && reservation.expires_at && (
        <CountdownTimer
          expiresAt={reservation.expires_at}
          active={isHeld}
          onExpire={onExpire}
          label="Confirm before hold expires"
        />
      )}

      {(isHeld || canCancel || (isConfirmed && onViewConfirmation)) && (
        <div className="booking-actions">
          {isConfirmed && onViewConfirmation && (
            <button
              type="button"
              className="btn btn-outline-gold btn-sm"
              onClick={() => onViewConfirmation(reservation)}
              disabled={isBusy}
            >
              View Pass
            </button>
          )}

          {canCancel && onCancel && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onCancel(reservation)}
              disabled={isBusy}
            >
              <XCircle size={15} />
              {isHeld ? 'Cancel Hold' : 'Cancel Booking'}
            </button>
          )}

          {isHeld && onConfirm && (
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => onConfirm(reservation)}
              disabled={isBusy}
            >
              <CheckCircle2 size={15} />
              {isBusy ? 'Processing...' : 'Confirm Booking'}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
