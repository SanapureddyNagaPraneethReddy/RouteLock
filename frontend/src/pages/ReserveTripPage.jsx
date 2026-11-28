import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  KeyRound,
  Lock,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { CountdownTimer } from '../components/CountdownTimer';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  cancelReservation,
  confirmReservation,
  getReservation,
  holdSeats,
} from '../services/reservationService';
import { getTrip } from '../services/tripService';
import { getErrorMessage } from '../utils/errors';
import { formatBookingRef, formatDateTime, formatPriceCents } from '../utils/formatters';
import {
  getOrCreateConfirmIdempotencyKey,
  peekConfirmIdempotencyKey,
} from '../utils/idempotency';

export function ReserveTripPage() {
  const { tripId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const holdIdParam = searchParams.get('holdId');

  const { user, isOrganiser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [trip, setTrip] = useState(null);
  const [reservation, setReservation] = useState(null);
  const [quantity, setQuantity] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [submittingHold, setSubmittingHold] = useState(false);
  const [submittingConfirm, setSubmittingConfirm] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const loadState = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const tripData = await getTrip(tripId);
        setTrip(tripData);
        setQuantity((prev) => {
          if (tripData.available_seats <= 0) return 1;
          return Math.min(Math.max(1, prev), tripData.available_seats);
        });

        if (holdIdParam) {
          const resData = await getReservation(holdIdParam);
          setReservation(resData);
        } else {
          setReservation(null);
        }
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(getErrorMessage(err, 'Unable to load trip reservation details.'));
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [tripId, holdIdParam],
  );

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleCreateHold = async () => {
    if (!trip || submittingHold) return;
    setActionError('');
    setSubmittingHold(true);
    try {
      const created = await holdSeats(trip.id, quantity);
      setReservation(created);
      setSearchParams({ holdId: String(created.id) }, { replace: true });
      const refreshedTrip = await getTrip(trip.id);
      setTrip(refreshedTrip);
      toast.success(
        `${created.quantity} ${created.quantity === 1 ? 'seat' : 'seats'} locked for 120 seconds.`,
        'Seat Hold Created',
      );
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to reserve seats.');
      setActionError(msg);
      toast.error(msg, 'Hold Conflict');
      try {
        const refreshedTrip = await getTrip(trip.id);
        setTrip(refreshedTrip);
      } catch {
        // Keep primary conflict message visible.
      }
    } finally {
      setSubmittingHold(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!reservation || !user || submittingConfirm) return;
    setActionError('');
    setSubmittingConfirm(true);
    const { key, reused } = getOrCreateConfirmIdempotencyKey(user.id, reservation.id);
    try {
      const confirmed = await confirmReservation(reservation.id, key);
      setReservation(confirmed);
      toast.success(
        reused
          ? 'Booking confirmed using preserved idempotency key.'
          : 'Your seats are now confirmed.',
        'Booking Confirmed',
      );
      navigate(`/bookings/${confirmed.id}/confirmed`, {
        replace: true,
        state: { reservation: confirmed },
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to confirm reservation.');
      setActionError(msg);
      toast.error(msg, 'Confirmation Failed');
      await loadState({ silent: true });
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const handleCancelHold = async () => {
    if (!reservation || submittingCancel) return;
    setActionError('');
    setSubmittingCancel(true);
    try {
      const cancelled = await cancelReservation(reservation.id);
      setReservation(cancelled);
      setCancelModalOpen(false);
      const refreshedTrip = await getTrip(trip.id);
      setTrip(refreshedTrip);
      toast.info('Your seat hold was cancelled and seats were released.', 'Hold Cancelled');
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to cancel reservation.');
      setActionError(msg);
      setCancelModalOpen(false);
      toast.error(msg, 'Cancellation Failed');
      await loadState({ silent: true });
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleHoldExpired = useCallback(async () => {
    await loadState({ silent: true });
  }, [loadState]);

  const activeIdempotencyKey =
    user && reservation ? peekConfirmIdempotencyKey(user.id, reservation.id) : null;

  const backTarget = isOrganiser ? '/organiser' : '/dashboard';

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 40, paddingBottom: 64 }}>
        <LoadingSkeleton count={2} />
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="container" style={{ paddingTop: 40, paddingBottom: 64 }}>
        <ErrorState
          title="Reservation unavailable"
          message={error || 'Trip not found.'}
          onRetry={() => loadState()}
        />
      </div>
    );
  }

  const isHeld = reservation?.status === 'HELD';
  const isConfirmed = reservation?.status === 'CONFIRMED';
  const isExpiredOrCancelled =
    reservation?.status === 'EXPIRED' || reservation?.status === 'CANCELLED';

  const activeQuantity = reservation ? reservation.quantity : quantity;
  const totalPriceCents = activeQuantity * trip.price_cents;

  return (
    <div className="container" style={{ paddingTop: 36, paddingBottom: 72 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 24,
          flexWrap: 'wrap',
        }}
      >
        <Link to={backTarget} className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} />
          Back to Trips
        </Link>

        <button
          type="button"
          className="btn btn-outline-gold btn-sm"
          onClick={() => loadState()}
          disabled={submittingHold || submittingConfirm || submittingCancel}
        >
          <RefreshCw size={14} />
          Refresh Live Inventory
        </button>
      </div>

      <div className="reserve-grid">
        {/* Left Column: Trip Details & Quantity / Active Hold Controls */}
        <section className="card card-gold" style={{ padding: 28, display: 'grid', gap: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div>
              <span className="eyebrow">
                <Lock size={14} />
                Quantity-Based Seat Reservation
              </span>
              <h1 className="font-display" style={{ fontSize: 30, marginTop: 8 }}>
                {trip.title}
              </h1>
              <div className="trip-route-line" style={{ marginTop: 8 }}>
                <MapPin size={15} style={{ color: 'var(--gold-primary)' }} />
                <span>{trip.origin}</span>
                <ArrowRight size={15} style={{ color: 'var(--text-muted)' }} />
                <span>{trip.destination}</span>
              </div>
            </div>

            <StatusBadge status={reservation ? reservation.status : trip.available_seats > 0 ? 'AVAILABLE' : 'SOLDOUT'} />
          </div>

          <div className="trip-meta-grid">
            <div className="trip-meta-item">
              <Calendar size={15} style={{ color: 'var(--gold-primary)' }} />
              <span>Departure: {formatDateTime(trip.departure_time)}</span>
            </div>
            <div className="trip-meta-item">
              <span style={{ color: 'var(--gold-champagne)', fontWeight: 600 }}>
                {trip.available_seats} of {trip.total_seats} seats available
              </span>
            </div>
          </div>

          {actionError && (
            <div className="auth-alert" role="alert">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{actionError}</span>
            </div>
          )}

          {!reservation && (
            <>
              <div
                style={{
                  padding: 18,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>Select Number of Seats</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                    RouteLock manages coach capacity atomically—no manual seat numbering required.
                  </div>
                </div>

                <div className="qty-control">
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="Decrease seat quantity"
                    disabled={quantity <= 1 || submittingHold || trip.available_seats <= 0}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    <Minus size={16} />
                  </button>
                  <span
                    className="mono"
                    style={{ minWidth: 32, textAlign: 'center', fontSize: 18, fontWeight: 700 }}
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="Increase seat quantity"
                    disabled={quantity >= trip.available_seats || submittingHold || trip.available_seats <= 0}
                    onClick={() => setQuantity((q) => Math.min(trip.available_seats, q + 1))}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-gold btn-lg"
                disabled={trip.available_seats <= 0 || submittingHold}
                onClick={handleCreateHold}
              >
                <Lock size={17} />
                {trip.available_seats <= 0
                  ? 'Sold Out'
                  : submittingHold
                    ? 'Locking Seats...'
                    : `Reserve ${quantity} ${quantity === 1 ? 'Seat' : 'Seats'} (120s Hold)`}
              </button>
            </>
          )}

          {isHeld && (
            <div style={{ display: 'grid', gap: 16 }}>
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--gold-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Reservation Reference
                  </div>
                  <div className="booking-ref" style={{ fontSize: 16 }}>
                    {formatBookingRef(reservation.id)}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Reserved Quantity</div>
                  <div style={{ fontWeight: 600 }}>
                    {reservation.quantity} {reservation.quantity === 1 ? 'seat' : 'seats'}
                  </div>
                </div>
              </div>

              <CountdownTimer
                expiresAt={reservation.expires_at}
                active={isHeld}
                onExpire={handleHoldExpired}
              />

              {activeIdempotencyKey && (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <KeyRound size={14} style={{ color: 'var(--gold-primary)' }} />
                  <span>
                    Persisted idempotency key:{' '}
                    <code className="mono">{activeIdempotencyKey}</code>
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-gold btn-lg"
                  style={{ flex: 1 }}
                  disabled={submittingConfirm || submittingCancel}
                  onClick={handleConfirmBooking}
                >
                  <CheckCircle2 size={18} />
                  {submittingConfirm ? 'Confirming...' : 'Confirm Booking'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-lg"
                  disabled={submittingConfirm || submittingCancel}
                  onClick={() => setCancelModalOpen(true)}
                >
                  <XCircle size={18} />
                  Cancel Hold
                </button>
              </div>
            </div>
          )}

          {isConfirmed && (
            <div style={{ display: 'grid', gap: 14 }}>
              <p style={{ color: '#86efac', fontSize: 14 }}>
                Reservation {formatBookingRef(reservation.id)} is confirmed.
              </p>
              <Link
                to={`/bookings/${reservation.id}/confirmed`}
                className="btn btn-gold"
                style={{ justifySelf: 'start' }}
              >
                View Confirmation Details
              </Link>
            </div>
          )}

          {isExpiredOrCancelled && (
            <div style={{ display: 'grid', gap: 14 }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                This reservation is <strong>{reservation.status}</strong> and its seats have been
                returned to live trip inventory.
              </p>
              <button
                type="button"
                className="btn btn-gold"
                style={{ justifySelf: 'start' }}
                onClick={() => {
                  setReservation(null);
                  setSearchParams({}, { replace: true });
                  loadState();
                }}
              >
                Start a New Reservation
              </button>
            </div>
          )}
        </section>

        {/* Right Column: Price Breakdown */}
        <aside className="card" style={{ padding: 26, display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 22 }}>
            Booking Summary
          </h2>

          <div>
            <div className="summary-row">
              <span style={{ color: 'var(--text-secondary)' }}>Route</span>
              <span>
                {trip.origin} &rarr; {trip.destination}
              </span>
            </div>
            <div className="summary-row">
              <span style={{ color: 'var(--text-secondary)' }}>Price per Seat</span>
              <span>{formatPriceCents(trip.price_cents)}</span>
            </div>
            <div className="summary-row">
              <span style={{ color: 'var(--text-secondary)' }}>Seat Quantity</span>
              <span>{activeQuantity}</span>
            </div>
            <div className="summary-row">
              <span style={{ color: 'var(--text-secondary)' }}>Live Seats Open</span>
              <span>{trip.available_seats}</span>
            </div>
            <div
              className="summary-row"
              style={{ borderBottom: 'none', paddingTop: 14, fontSize: 17, fontWeight: 700 }}
            >
              <span>Total Price</span>
              <span style={{ color: 'var(--gold-primary)', fontFamily: 'var(--font-display)', fontSize: 24 }}>
                {formatPriceCents(totalPriceCents)}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}
          >
            Confirmed bookings are finalized without simulated card forms—RouteLock executes
            idempotent seat confirmation directly against your authenticated account.
          </div>
        </aside>
      </div>

      <ConfirmationModal
        open={cancelModalOpen}
        title="Cancel Seat Hold?"
        description="Cancelling releases your held seats immediately back into live trip availability."
        confirmLabel="Yes, Cancel Hold"
        confirmVariant="danger"
        loading={submittingCancel}
        onConfirm={handleCancelHold}
        onCancel={() => setCancelModalOpen(false)}
      />
    </div>
  );
}
