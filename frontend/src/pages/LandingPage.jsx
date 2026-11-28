import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import luxuryCoachHero from '../assets/luxury-coach-hero.jpg';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { TripCard } from '../components/TripCard';
import { useAuth } from '../context/AuthContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { listTrips } from '../services/tripService';
import { getErrorMessage } from '../utils/errors';
import { toDateInputValue } from '../utils/formatters';

function CoachFallbackBackdrop() {
  return (
    <svg
      viewBox="0 0 1200 600"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: '100%', height: '100%', opacity: 0.35 }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="coachGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#0B0B0D" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="600" fill="#0B0B0D" />
      <path
        d="M280 390 L330 245 Q348 220 390 220 L980 220 Q1035 220 1055 270 L1085 360 L1085 415 L280 415 Z"
        fill="url(#coachGold)"
        stroke="#D4AF37"
        strokeOpacity="0.45"
        strokeWidth="2"
      />
      <circle cx="430" cy="420" r="34" fill="#18181B" stroke="#D4AF37" strokeWidth="3" />
      <circle cx="930" cy="420" r="34" fill="#18181B" stroke="#D4AF37" strokeWidth="3" />
    </svg>
  );
}

export function LandingPage() {
  const { isAuthenticated, isOrganiser } = useAuth();
  const navigate = useNavigate();

  const [imageFailed, setImageFailed] = useState(false);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [originQuery, setOriginQuery] = useState('');
  const [destinationQuery, setDestinationQuery] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [appliedFilter, setAppliedFilter] = useState({
    origin: '',
    destination: '',
    date: '',
  });

  const loadTrips = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const data = await listTrips();
      setTrips(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(getErrorMessage(err, 'Unable to load available routes right now.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  useAutoRefresh(() => loadTrips({ silent: true }), 20000, true);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setAppliedFilter({
      origin: originQuery.trim().toLowerCase(),
      destination: destinationQuery.trim().toLowerCase(),
      date: travelDate,
    });
  };

  const handleClearSearch = () => {
    setOriginQuery('');
    setDestinationQuery('');
    setTravelDate('');
    setAppliedFilter({ origin: '', destination: '', date: '' });
  };

  const filteredTrips = useMemo(() => {
    return trips.filter((trip) => {
      if (
        appliedFilter.origin &&
        !trip.origin.toLowerCase().includes(appliedFilter.origin)
      ) {
        return false;
      }
      if (
        appliedFilter.destination &&
        !trip.destination.toLowerCase().includes(appliedFilter.destination)
      ) {
        return false;
      }
      if (
        appliedFilter.date &&
        toDateInputValue(trip.departure_time) !== appliedFilter.date
      ) {
        return false;
      }
      return true;
    });
  }, [trips, appliedFilter]);

  const handleReserveClick = (trip) => {
    navigate(`/trips/${trip.id}/reserve`);
  };

  const hasActiveFilters = Boolean(
    appliedFilter.origin || appliedFilter.destination || appliedFilter.date,
  );

  return (
    <div>
      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-media">
          {imageFailed ? (
            <CoachFallbackBackdrop />
          ) : (
            <img
              src={luxuryCoachHero}
              alt="RouteLock luxury executive coach parked outside a twilight architectural terminal"
              onError={() => setImageFailed(true)}
            />
          )}
          <div className="hero-overlay" />
        </div>

        <div className="container">
          <div className="hero-content">
            <span className="eyebrow">
              <ShieldCheck size={15} />
              Atomic PostgreSQL Seat Locking
            </span>

            <h1 className="hero-title">
              Your Journey. <span className="hero-title-gold">Your Seat.</span> Guaranteed.
            </h1>

            <p className="hero-subtitle">
              Reserve executive intercity coach seats with real-time availability, strict
              120-second transactional holds, and idempotent confirmation backed directly by
              PostgreSQL row-level locking.
            </p>

            <div className="hero-cta-row">
              <a href="#explore-trips" className="btn btn-gold btn-lg">
                Explore Trips
                <ArrowRight size={17} />
              </a>
              <a href="#how-it-works" className="btn btn-outline-gold btn-lg">
                How It Works
              </a>
              {isAuthenticated && (
                <Link
                  to={isOrganiser ? '/organiser' : '/dashboard'}
                  className="btn btn-ghost btn-lg"
                >
                  Open {isOrganiser ? 'Organiser Console' : 'Dashboard'}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Search & Live Routes Section */}
      <section id="explore-trips" className="search-section">
        <div className="container">
          <form className="card search-panel" onSubmit={handleSearchSubmit} aria-label="Search trips">
            <div className="search-grid">
              <div className="field">
                <label className="field-label" htmlFor="search-origin">
                  Origin City
                </label>
                <div className="field-input-wrap">
                  <MapPin size={16} className="field-icon" />
                  <input
                    id="search-origin"
                    type="text"
                    className="input input-with-icon"
                    placeholder="e.g. Bengaluru"
                    value={originQuery}
                    onChange={(e) => setOriginQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="search-destination">
                  Destination City
                </label>
                <div className="field-input-wrap">
                  <MapPin size={16} className="field-icon" />
                  <input
                    id="search-destination"
                    type="text"
                    className="input input-with-icon"
                    placeholder="e.g. Mysuru"
                    value={destinationQuery}
                    onChange={(e) => setDestinationQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="search-date">
                  Travel Date
                </label>
                <div className="field-input-wrap">
                  <Calendar size={16} className="field-icon" />
                  <input
                    id="search-date"
                    type="date"
                    className="input input-with-icon"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button type="submit" className="btn btn-gold" style={{ minHeight: 44 }}>
                  <Search size={16} />
                  Search Trips
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ minHeight: 44 }}
                    onClick={handleClearSearch}
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Available Routes from Live DB */}
      <section className="section-block" style={{ paddingTop: 12 }}>
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Live Schedule</span>
              <h2 className="section-title">Available Routes</h2>
            </div>
            <button
              type="button"
              className="btn btn-outline-gold btn-sm"
              onClick={() => loadTrips()}
              disabled={loading}
            >
              <RefreshCw size={15} />
              Refresh Availability
            </button>
          </div>

          {loading ? (
            <LoadingSkeleton count={3} />
          ) : error ? (
            <ErrorState title="Could not load live trips" message={error} onRetry={() => loadTrips()} />
          ) : filteredTrips.length === 0 ? (
            <EmptyState
              title={hasActiveFilters ? 'No matching routes found' : 'No trips published yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your origin, destination, or travel date filters.'
                  : 'Organisers can publish scheduled coach departures from the Organiser Console.'
              }
              action={
                hasActiveFilters ? (
                  <button type="button" className="btn btn-outline-gold btn-sm" onClick={handleClearSearch}>
                    Show All Trips
                  </button>
                ) : (
                  <Link to="/register" className="btn btn-gold btn-sm">
                    Get Started
                  </Link>
                )
              }
            />
          ) : (
            <div className="trips-grid">
              {filteredTrips.map((trip) => (
                <TripCard key={trip.id} trip={trip} onReserve={handleReserveClick} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Why Choose RouteLock */}
      <section className="section-block" style={{ borderTop: '1px solid var(--border-subtle)' }}>
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Engineered Guarantees</span>
              <h2 className="section-title">Why Choose RouteLock</h2>
            </div>
          </div>

          <div className="features-grid">
            <article className="card card-gold feature-card">
              <div className="feature-icon" aria-hidden="true">
                <Zap size={21} />
              </div>
              <h3 className="font-display" style={{ fontSize: 22 }}>
                Real-Time Availability
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                Every listing reconciles expired holds directly against PostgreSQL timestamps, so
                displayed open seats always match conserved trip capacity.
              </p>
            </article>

            <article className="card card-gold feature-card">
              <div className="feature-icon" aria-hidden="true">
                <Lock size={21} />
              </div>
              <h3 className="font-display" style={{ fontSize: 22 }}>
                Secure Seat Reservation
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                Capacity updates execute inside ACID transactions with deterministic row-level
                locking (`SELECT ... FOR UPDATE`), eliminating overselling under peak concurrency.
              </p>
            </article>

            <article className="card card-gold feature-card">
              <div className="feature-icon" aria-hidden="true">
                <CheckCircle2 size={21} />
              </div>
              <h3 className="font-display" style={{ fontSize: 22 }}>
                Instant Confirmation
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                User-scoped idempotency keys store deterministic confirmation responses so network
                retries and page refreshes never double-confirm or fail inconsistently.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="section-block"
        style={{ borderTop: '1px solid var(--border-subtle)', background: 'rgba(24, 24, 27, 0.35)' }}
      >
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Seamless Flow</span>
              <h2 className="section-title">How It Works</h2>
            </div>
          </div>

          <div className="steps-grid">
            <article className="card step-card">
              <div className="step-number">01</div>
              <h3 className="font-display" style={{ fontSize: 21 }}>
                Select Route &amp; Seat Quantity
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                Browse active coach departures with live seat counts and choose the exact number of
                seats you need.
              </p>
            </article>

            <article className="card step-card">
              <div className="step-number">02</div>
              <h3 className="font-display" style={{ fontSize: 21 }}>
                Lock Seats for 120 Seconds
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                RouteLock atomically reserves your seats and begins a server-verified countdown
                window (`HOLD_TTL_SECONDS`).
              </p>
            </article>

            <article className="card step-card">
              <div className="step-number">03</div>
              <h3 className="font-display" style={{ fontSize: 21 }}>
                Confirm with Guarantee
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                Finalize your booking using an idempotent confirmation key or cancel cleanly to
                release seats immediately back into live inventory.
              </p>
            </article>
          </div>

          <div
            className="card card-gold"
            style={{
              marginTop: 28,
              padding: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Clock size={20} style={{ color: 'var(--gold-primary)' }} />
              <div>
                <div style={{ fontWeight: 600 }}>Ready to lock your next departure?</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Create a customer or organiser account to reserve seats or publish coach routes.
                </div>
              </div>
            </div>
            <Link to={isAuthenticated ? (isOrganiser ? '/organiser' : '/dashboard') : '/register'} className="btn btn-gold">
              {isAuthenticated ? 'Go to Dashboard' : 'Get Started'}
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
