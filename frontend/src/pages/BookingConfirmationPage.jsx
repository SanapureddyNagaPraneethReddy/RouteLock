import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Ticket } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { getReservation } from '../services/reservationService';
import { getErrorMessage } from '../utils/errors';
import { formatBookingRef, formatDateTime, formatPriceCents } from '../utils/formatters';
import { peekConfirmIdempotencyKey } from '../utils/idempotency';

export function BookingConfirmationPage() {
  const { reservationId } = useParams();
  const location = useLocation();
  const { user, isOrganiser } = useAuth();

  const [reservation, setReservation] = useState(location.state?.reservation || null);
  const [loading, setLoading] = useState(!location.state?.reservation);
  const [error, setError] = useState(null);

  const loadReservation = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getReservation(reservationId);
      setReservation(data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load booking confirmation.'));
    } finally {
      setLoading(false);
    }
  }, [reservationId]);

  useEffect(() => {
    if (!location.state?.reservation) {
      loadReservation();
    }
  }, [location.state, loadReservation]);

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 72 }}>
        <LoadingSkeleton count={1} />
      </div>
    );
  }

  if (error || !reservation) {
    return (
      <div className="container" style={{ paddingTop: 48, paddingBottom: 72 }}>
        <ErrorState
          title="Confirmation unavailable"
          message={error || 'Reservation could not be retrieved.'}
          onRetry={loadReservation}
        />
      </div>
    );
  }

  const totalPriceCents = (reservation.trip?.price_cents ?? 0) * reservation.quantity;
  const idempotencyKey = user ? peekConfirmIdempotencyKey(user.id, reservation.id) : null;

  return (
    <div className="container" style={{ paddingTop: 44, paddingBottom: 80 }}>
      <div className="card card-gold confirmation-hero">
        <div className="confirmation-badge" aria-hidden="true">
          <CheckCircle2 size={36} />
        </div>

        <span className="eyebrow" style={{ justifyContent: 'center' }}>
          Reservation Finalized
        </span>

        <h1 className="font-display" style={{ fontSize: 34, marginTop: 10 }}>
          Booking Confirmed
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
          Your seats are permanently locked in PostgreSQL under reference{' '}
          <strong className="mono" style={{ color: 'var(--gold-champagne)' }}>
            {formatBookingRef(reservation.id)}
          </strong>
          .
        </p>

        <div
          className="booking-details-grid"
          style={{ textAlign: 'left', marginTop: 26, marginBottom: 22 }}
        >
          <div>
            <div className="booking-detail-label">Booking Reference</div>
            <div className="booking-detail-value mono" style={{ color: 'var(--gold-primary)' }}>
              {formatBookingRef(reservation.id)}
            </div>
          </div>
          <div>
            <div className="booking-detail-label">Status</div>
            <div style={{ marginTop: 4 }}>
              <StatusBadge status={reservation.status} />
            </div>
          </div>
          <div>
            <div className="booking-detail-label">Passenger</div>
            <div className="booking-detail-value">{user?.full_name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{user?.email}</div>
          </div>
          <div>
            <div className="booking-detail-label">Confirmed At</div>
            <div className="booking-detail-value">{formatDateTime(reservation.confirmed_at)}</div>
          </div>
          <div>
            <div className="booking-detail-label">Trip</div>
            <div className="booking-detail-value">
              {reservation.trip?.title || `Trip #${reservation.trip_id}`}
            </div>
            {reservation.trip && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {reservation.trip.origin} &rarr; {reservation.trip.destination}
              </div>
            )}
          </div>
          <div>
            <div className="booking-detail-label">Departure</div>
            <div className="booking-detail-value">
              {reservation.trip ? formatDateTime(reservation.trip.departure_time) : '—'}
            </div>
          </div>
          <div>
            <div className="booking-detail-label">Seats Reserved</div>
            <div className="booking-detail-value">
              {reservation.quantity} {reservation.quantity === 1 ? 'seat' : 'seats'}
            </div>
          </div>
          <div>
            <div className="booking-detail-label">Total Price</div>
            <div className="booking-detail-value" style={{ color: 'var(--gold-champagne)' }}>
              {formatPriceCents(totalPriceCents)}
            </div>
          </div>
        </div>

        {idempotencyKey && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 24,
              maxWidth: '100%',
              wordBreak: 'break-all',
            }}
          >
            <KeyRound size={14} style={{ color: 'var(--gold-primary)', flexShrink: 0 }} />
            <span>
              Idempotency-Key: <code className="mono">{idempotencyKey}</code>
            </span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/my-bookings" className="btn btn-gold btn-lg">
            <Ticket size={17} />
            View My Bookings
          </Link>
          <Link
            to={isOrganiser ? '/organiser' : '/dashboard'}
            className="btn btn-outline-gold btn-lg"
          >
            Explore More Trips
            <ArrowRight size={17} />
          </Link>
        </div>
      </div>
    </div>
  );
}
