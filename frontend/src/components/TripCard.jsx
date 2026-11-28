import { ArrowRight, Calendar, MapPin, Users } from 'lucide-react';
import { formatDateTime, formatPriceCents } from '../utils/formatters';
import { StatusBadge } from './StatusBadge';

export function TripCard({ trip, onReserve, actionLabel = 'Reserve Seats', showDetails = false }) {
  const soldOut = trip.available_seats <= 0;
  const capacityRatio =
    trip.total_seats > 0
      ? Math.max(0, Math.min(100, Math.round((trip.available_seats / trip.total_seats) * 100)))
      : 0;
  const isLow = !soldOut && capacityRatio <= 25;

  return (
    <article className="card card-gold trip-card">
      <div className="trip-card-head">
        <div style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 8 }}>
            <StatusBadge status={soldOut ? 'SOLDOUT' : 'AVAILABLE'} />
          </div>
          <h3 className="trip-card-title">{trip.title}</h3>
          <div className="trip-route-line">
            <MapPin size={14} style={{ color: 'var(--gold-primary)', flexShrink: 0 }} />
            <span>{trip.origin}</span>
            <ArrowRight size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <span>{trip.destination}</span>
          </div>
        </div>

        <div className="trip-price">
          <div className="trip-price-amount">{formatPriceCents(trip.price_cents)}</div>
          <div className="trip-price-unit">per seat</div>
        </div>
      </div>

      <div className="trip-meta-grid">
        <div className="trip-meta-item">
          <Calendar size={15} style={{ color: 'var(--gold-primary)', flexShrink: 0 }} />
          <span>{formatDateTime(trip.departure_time)}</span>
        </div>
        <div className="trip-meta-item">
          <Users size={15} style={{ color: 'var(--gold-primary)', flexShrink: 0 }} />
          <span>
            {trip.available_seats} of {trip.total_seats} seats open
          </span>
        </div>
      </div>

      <div className="availability-block">
        <div className="availability-row">
          <span style={{ color: 'var(--text-secondary)' }}>Live Availability</span>
          <span style={{ color: soldOut ? '#fca5a5' : 'var(--gold-champagne)', fontWeight: 600 }}>
            {soldOut ? 'Sold Out' : `${trip.available_seats} seats available`}
          </span>
        </div>
        <div className="availability-track" aria-hidden="true">
          <div
            className={`availability-fill ${isLow ? 'low' : ''}`}
            style={{ width: `${capacityRatio}%` }}
          />
        </div>
        {showDetails && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--text-muted)',
              marginTop: 2,
            }}
          >
            <span>Held: {trip.held_seats ?? 0}</span>
            <span>Confirmed: {trip.confirmed_seats ?? 0}</span>
            <span>Total: {trip.total_seats}</span>
          </div>
        )}
      </div>

      <div className="trip-card-foot">
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          120s atomic seat lock
        </span>
        {onReserve && (
          <button
            type="button"
            className={`btn btn-sm ${soldOut ? 'btn-ghost' : 'btn-gold'}`}
            disabled={soldOut}
            onClick={() => onReserve(trip)}
          >
            {soldOut ? 'Sold Out' : actionLabel}
            {!soldOut && <ArrowRight size={14} />}
          </button>
        )}
      </div>
    </article>
  );
}
