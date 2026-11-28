import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bus,
  CheckCircle2,
  LayoutDashboard,
  MapPin,
  PlusSquare,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { StatusBadge } from '../components/StatusBadge';
import { TripCard } from '../components/TripCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { createTrip, listTrips, reconcileTrip } from '../services/tripService';
import { getErrorMessage } from '../utils/errors';
import { formatDateTime, formatPriceCents } from '../utils/formatters';

const VIEWS = ['overview', 'create', 'manage', 'inventory'];

export function OrganiserDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get('view') || 'overview';
  const activeView = VIEWS.includes(rawView) ? rawView : 'overview';

  const setView = (nextView) => {
    if (nextView === 'overview') {
      setSearchParams({});
    } else {
      setSearchParams({ view: nextView });
    }
  };

  const [allTrips, setAllTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Selected trip for Details & Reconciliation
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [reconciliation, setReconciliation] = useState(null);
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const [reconcileError, setReconcileError] = useState(null);

  // Create Trip Form
  const [title, setTitle] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [departureLocal, setDepartureLocal] = useState('');
  const [priceDollars, setPriceDollars] = useState('');
  const [totalSeats, setTotalSeats] = useState('40');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadTrips = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const data = await listTrips();
      setAllTrips(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(getErrorMessage(err, 'Unable to load organiser trips.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  useAutoRefresh(() => loadTrips({ silent: true }), 15000, true);

  const myTrips = useMemo(
    () => allTrips.filter((trip) => trip.organiser_id === user?.id),
    [allTrips, user],
  );

  useEffect(() => {
    if (myTrips.length === 0) {
      setSelectedTripId(null);
      setReconciliation(null);
      return;
    }
    setSelectedTripId((prev) => {
      if (prev && myTrips.some((t) => t.id === prev)) {
        return prev;
      }
      return myTrips[0].id;
    });
  }, [myTrips]);

  const fetchReconciliation = useCallback(async (tripId) => {
    if (!tripId) return;
    setReconcileLoading(true);
    setReconcileError(null);
    try {
      const data = await reconcileTrip(tripId);
      setReconciliation(data);
    } catch (err) {
      setReconciliation(null);
      setReconcileError(getErrorMessage(err, 'Unable to run inventory reconciliation.'));
    } finally {
      setReconcileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedTripId && (activeView === 'inventory' || activeView === 'manage')) {
      fetchReconciliation(selectedTripId);
    }
  }, [selectedTripId, activeView, fetchReconciliation]);

  const overviewStats = useMemo(() => {
    return myTrips.reduce(
      (acc, t) => {
        acc.totalTrips += 1;
        acc.totalCapacity += t.total_seats || 0;
        acc.availableSeats += t.available_seats || 0;
        acc.heldSeats += t.held_seats || 0;
        acc.confirmedSeats += t.confirmed_seats || 0;
        return acc;
      },
      {
        totalTrips: 0,
        totalCapacity: 0,
        availableSeats: 0,
        heldSeats: 0,
        confirmedSeats: 0,
      },
    );
  }, [myTrips]);

  const handleCreateTrip = async (event) => {
    event.preventDefault();
    setCreateError('');

    const cleanTitle = title.trim();
    const cleanOrigin = origin.trim();
    const cleanDestination = destination.trim();
    const parsedPrice = Number(priceDollars);
    const parsedSeats = Number(totalSeats);

    if (!cleanTitle || !cleanOrigin || !cleanDestination) {
      setCreateError('Title, origin, and destination are required.');
      return;
    }
    if (!departureLocal) {
      setCreateError('Please select a departure date and time.');
      return;
    }
    const departureDate = new Date(departureLocal);
    if (Number.isNaN(departureDate.getTime())) {
      setCreateError('Departure date and time is invalid.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setCreateError('Ticket price must be zero or greater.');
      return;
    }
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1 || parsedSeats > 100000) {
      setCreateError('Seat capacity must be a whole number between 1 and 100,000.');
      return;
    }

    const priceCents = Math.round(parsedPrice * 100);

    setCreating(true);
    try {
      const created = await createTrip({
        title: cleanTitle,
        origin: cleanOrigin,
        destination: cleanDestination,
        departure_time: departureDate.toISOString(),
        price_cents: priceCents,
        total_seats: parsedSeats,
      });
      toast.success(`Trip "${created.title}" created with ${created.total_seats} seats.`, 'Trip Published');
      setTitle('');
      setOrigin('');
      setDestination('');
      setDepartureLocal('');
      setPriceDollars('');
      setTotalSeats('40');
      await loadTrips({ silent: true });
      setSelectedTripId(created.id);
      setView('manage');
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to create trip.');
      setCreateError(msg);
      toast.error(msg, 'Trip Creation Failed');
    } finally {
      setCreating(false);
    }
  };

  const selectedTrip = useMemo(
    () => myTrips.find((t) => t.id === selectedTripId) || null,
    [myTrips, selectedTripId],
  );

  const sidebarItems = [
    {
      key: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      onClick: () => setView('overview'),
      active: activeView === 'overview',
    },
    {
      key: 'create',
      label: 'Create Trip',
      icon: PlusSquare,
      onClick: () => setView('create'),
      active: activeView === 'create',
    },
    {
      key: 'manage',
      label: 'Manage Trips',
      icon: Bus,
      onClick: () => setView('manage'),
      active: activeView === 'manage',
      badge: myTrips.length,
    },
    {
      key: 'inventory',
      label: 'Live Inventory',
      icon: Activity,
      onClick: () => setView('inventory'),
      active: activeView === 'inventory',
    },
  ];

  return (
    <DashboardLayout roleLabel="Organiser Console" sidebarItems={sidebarItems}>
      <div className="dash-header">
        <div>
          <span className="eyebrow">Operations &amp; Reconciliation</span>
          <h1 className="dash-title">
            {activeView === 'overview' && `Organiser Overview — ${user?.full_name}`}
            {activeView === 'create' && 'Create Scheduled Trip'}
            {activeView === 'manage' && 'Manage Published Trips'}
            {activeView === 'inventory' && 'Live Inventory Reconciliation'}
          </h1>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline-gold btn-sm"
            onClick={() => {
              loadTrips({ silent: true });
              if (selectedTripId) {
                fetchReconciliation(selectedTripId);
              }
            }}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} />
            {refreshing ? 'Refreshing...' : 'Refresh Live Data'}
          </button>
          {activeView !== 'create' && (
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => setView('create')}
            >
              <PlusSquare size={15} />
              New Trip
            </button>
          )}
        </div>
      </div>

      {/* Overview Stats (shown on Overview & Inventory) */}
      {(activeView === 'overview' || activeView === 'inventory') && (
        loading ? (
          <LoadingSkeleton variant="stats" count={5} />
        ) : (
          <div className="stats-grid">
            <div className="card card-gold stat-card">
              <span className="stat-label">Total Trips</span>
              <span className="stat-value">{overviewStats.totalTrips}</span>
            </div>
            <div className="card card-gold stat-card">
              <span className="stat-label">Total Capacity</span>
              <span className="stat-value">{overviewStats.totalCapacity}</span>
            </div>
            <div className="card card-gold stat-card">
              <span className="stat-label">Available Seats</span>
              <span className="stat-value">{overviewStats.availableSeats}</span>
            </div>
            <div className="card card-gold stat-card">
              <span className="stat-label">Held Seats</span>
              <span className="stat-value" style={{ color: 'var(--gold-primary)' }}>
                {overviewStats.heldSeats}
              </span>
            </div>
            <div className="card card-gold stat-card">
              <span className="stat-label">Confirmed Seats</span>
              <span className="stat-value" style={{ color: '#86efac' }}>
                {overviewStats.confirmedSeats}
              </span>
            </div>
          </div>
        )
      )}

      {/* Overview View */}
      {activeView === 'overview' && (
        loading ? (
          <LoadingSkeleton count={2} />
        ) : error ? (
          <ErrorState title="Unable to load organiser overview" message={error} onRetry={() => loadTrips()} />
        ) : myTrips.length === 0 ? (
          <EmptyState
            icon={Bus}
            title="No organiser trips created yet"
            description="Publish your first coach departure to start accepting real-time seat holds and track exact inventory."
            action={
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setView('create')}>
                Create Your First Trip
              </button>
            }
          />
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <h2 className="font-display" style={{ fontSize: 22 }}>
                Your Active Routes
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView('inventory')}>
                Inspect Reconciliation
              </button>
            </div>
            <div className="trips-grid">
              {myTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  showDetails
                  actionLabel="Inspect Inventory"
                  onReserve={(selected) => {
                    setSelectedTripId(selected.id);
                    setView('inventory');
                  }}
                />
              ))}
            </div>
          </div>
        )
      )}

      {/* Create Trip View */}
      {activeView === 'create' && (
        <section className="card card-gold" style={{ padding: 28, maxWidth: 680 }}>
          <h2 className="font-display" style={{ fontSize: 24, marginBottom: 6 }}>
            Trip Schedule &amp; Capacity
          </h2>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 22 }}>
            Ticket prices are converted cleanly to integer <code className="mono">price_cents</code>{' '}
            for backend validation.
          </p>

          <form onSubmit={handleCreateTrip} style={{ display: 'grid', gap: 16 }} noValidate>
            {createError && (
              <div className="auth-alert" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{createError}</span>
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="trip-title">
                Trip Title
              </label>
              <input
                id="trip-title"
                type="text"
                className="input"
                placeholder="e.g. Midnight Gold Express 101"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              <div className="field">
                <label className="field-label" htmlFor="trip-origin">
                  Origin
                </label>
                <input
                  id="trip-origin"
                  type="text"
                  className="input"
                  placeholder="e.g. Bengaluru"
                  maxLength={120}
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="trip-destination">
                  Destination
                </label>
                <input
                  id="trip-destination"
                  type="text"
                  className="input"
                  placeholder="e.g. Mysuru"
                  maxLength={120}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  required
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 14,
              }}
            >
              <div className="field">
                <label className="field-label" htmlFor="trip-departure">
                  Departure Date &amp; Time
                </label>
                <input
                  id="trip-departure"
                  type="datetime-local"
                  className="input"
                  value={departureLocal}
                  onChange={(e) => setDepartureLocal(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="trip-price">
                  Ticket Price (USD)
                </label>
                <input
                  id="trip-price"
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  placeholder="45.00"
                  value={priceDollars}
                  onChange={(e) => setPriceDollars(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="trip-seats">
                  Fixed Seat Capacity
                </label>
                <input
                  id="trip-seats"
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  className="input"
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-gold btn-lg" disabled={creating}>
                <PlusSquare size={17} />
                {creating ? 'Publishing Trip...' : 'Publish Trip'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-lg"
                onClick={() => setView('overview')}
                disabled={creating}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Manage Trips View */}
      {activeView === 'manage' && (
        loading ? (
          <LoadingSkeleton count={2} />
        ) : error ? (
          <ErrorState title="Unable to load trips" message={error} onRetry={() => loadTrips()} />
        ) : myTrips.length === 0 ? (
          <EmptyState
            icon={Bus}
            title="No trips published by this organiser"
            description="Create a trip first to view departure schedules and live capacity."
            action={
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setView('create')}>
                Create Trip
              </button>
            }
          />
        ) : (
          <div style={{ display: 'grid', gap: 22 }}>
            <div className="trips-grid">
              {myTrips.map((trip) => (
                <article
                  key={trip.id}
                  className="card card-gold trip-card"
                  style={{
                    borderColor:
                      selectedTripId === trip.id ? 'var(--gold-primary)' : undefined,
                  }}
                >
                  <div className="trip-card-head">
                    <div>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--gold-primary)' }}>
                        TRIP #{trip.id}
                      </span>
                      <h3 className="trip-card-title" style={{ marginTop: 4 }}>
                        {trip.title}
                      </h3>
                      <div className="trip-route-line">
                        <MapPin size={14} style={{ color: 'var(--gold-primary)' }} />
                        <span>
                          {trip.origin} &rarr; {trip.destination}
                        </span>
                      </div>
                    </div>
                    <div className="trip-price">
                      <div className="trip-price-amount">{formatPriceCents(trip.price_cents)}</div>
                      <div className="trip-price-unit">per seat</div>
                    </div>
                  </div>

                  <div className="booking-details-grid">
                    <div>
                      <div className="booking-detail-label">Departure</div>
                      <div className="booking-detail-value" style={{ fontSize: 13 }}>
                        {formatDateTime(trip.departure_time)}
                      </div>
                    </div>
                    <div>
                      <div className="booking-detail-label">Capacity</div>
                      <div className="booking-detail-value">
                        {trip.available_seats} / {trip.total_seats} open
                      </div>
                    </div>
                    <div>
                      <div className="booking-detail-label">Held / Confirmed</div>
                      <div className="booking-detail-value">
                        {trip.held_seats} held &middot; {trip.confirmed_seats} confirmed
                      </div>
                    </div>
                  </div>

                  <div className="trip-card-foot">
                    <StatusBadge status={trip.available_seats > 0 ? 'AVAILABLE' : 'SOLDOUT'} />
                    <button
                      type="button"
                      className="btn btn-outline-gold btn-sm"
                      onClick={() => {
                        setSelectedTripId(trip.id);
                        fetchReconciliation(trip.id);
                      }}
                    >
                      Trip Details &amp; Reconcile
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {selectedTrip && (
              <section className="card card-gold" style={{ padding: 24, display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <span className="eyebrow">Selected Trip Details</span>
                    <h3 className="font-display" style={{ fontSize: 24, marginTop: 4 }}>
                      {selectedTrip.title} (#{selectedTrip.id})
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => setView('inventory')}
                  >
                    Open Full Inventory Audit
                  </button>
                </div>

                <div className="booking-details-grid">
                  <div>
                    <div className="booking-detail-label">Route</div>
                    <div className="booking-detail-value">
                      {selectedTrip.origin} &rarr; {selectedTrip.destination}
                    </div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Departure</div>
                    <div className="booking-detail-value">
                      {formatDateTime(selectedTrip.departure_time)}
                    </div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Fare</div>
                    <div className="booking-detail-value">
                      {formatPriceCents(selectedTrip.price_cents)} ({selectedTrip.price_cents} cents)
                    </div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Created At</div>
                    <div className="booking-detail-value">
                      {formatDateTime(selectedTrip.created_at)}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        )
      )}

      {/* Live Inventory Reconciliation View */}
      {activeView === 'inventory' && (
        loading ? (
          <LoadingSkeleton count={1} />
        ) : error ? (
          <ErrorState title="Unable to load trips" message={error} onRetry={() => loadTrips()} />
        ) : myTrips.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No trips available for reconciliation"
            description="Create a trip to run live PostgreSQL inventory reconciliation."
            action={
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setView('create')}>
                Create Trip
              </button>
            }
          />
        ) : (
          <section className="card card-gold" style={{ padding: 26, display: 'grid', gap: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div className="field" style={{ flex: '1 1 280px', maxWidth: 440 }}>
                <label className="field-label" htmlFor="reconcile-trip-select">
                  Select Trip for Server Reconciliation (`GET /trips/{'{trip_id}'}/reconcile`)
                </label>
                <select
                  id="reconcile-trip-select"
                  className="input"
                  value={selectedTripId ?? ''}
                  onChange={(e) => setSelectedTripId(Number(e.target.value))}
                >
                  {myTrips.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.id} — {t.title} ({t.origin} &rarr; {t.destination})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="btn btn-gold btn-sm"
                disabled={reconcileLoading || !selectedTripId}
                onClick={() => fetchReconciliation(selectedTripId)}
              >
                <RefreshCw size={15} />
                {reconcileLoading ? 'Reconciling...' : 'Run Server Reconciliation'}
              </button>
            </div>

            {reconcileLoading ? (
              <LoadingSkeleton variant="stats" count={4} />
            ) : reconcileError ? (
              <ErrorState
                title="Reconciliation query failed"
                message={reconcileError}
                onRetry={() => fetchReconciliation(selectedTripId)}
              />
            ) : reconciliation ? (
              <div style={{ display: 'grid', gap: 18 }}>
                <div className="reconcile-formula">
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Conservation Invariant
                    </div>
                    <div style={{ fontWeight: 600, marginTop: 4 }}>
                      Total Seats = Available Seats + Held Seats + Confirmed Seats
                    </div>
                    <div className="mono" style={{ fontSize: 14, color: 'var(--gold-champagne)', marginTop: 6 }}>
                      {reconciliation.total_seats} = {reconciliation.available_seats} +{' '}
                      {reconciliation.held_seats} + {reconciliation.confirmed_seats}
                    </div>
                  </div>

                  <span
                    className={`status-badge ${
                      reconciliation.is_reconciled
                        ? 'status-badge-confirmed'
                        : 'status-badge-cancelled'
                    }`}
                  >
                    {reconciliation.is_reconciled ? (
                      <>
                        <CheckCircle2 size={14} /> Reconciled (G5 Verified)
                      </>
                    ) : (
                      <>
                        <AlertCircle size={14} /> Inventory Mismatch
                      </>
                    )}
                  </span>
                </div>

                <div className="booking-details-grid">
                  <div>
                    <div className="booking-detail-label">Total Capacity</div>
                    <div className="booking-detail-value">{reconciliation.total_seats}</div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Available Seats</div>
                    <div className="booking-detail-value">{reconciliation.available_seats}</div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Held Seats</div>
                    <div className="booking-detail-value" style={{ color: 'var(--gold-primary)' }}>
                      {reconciliation.held_seats}
                    </div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Confirmed Seats</div>
                    <div className="booking-detail-value" style={{ color: '#86efac' }}>
                      {reconciliation.confirmed_seats}
                    </div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Expired Seats (Released)</div>
                    <div className="booking-detail-value">{reconciliation.expired_seats}</div>
                  </div>
                  <div>
                    <div className="booking-detail-label">Cancelled Seats (Released)</div>
                    <div className="booking-detail-value">{reconciliation.cancelled_seats}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <ShieldCheck size={16} style={{ color: 'var(--gold-primary)' }} />
                  <span>
                    Status reported directly by backend row-locked reconciliation endpoint for Trip #
                    {reconciliation.trip_id}.
                  </span>
                </div>
              </div>
            ) : null}
          </section>
        )
      )}
    </DashboardLayout>
  );
}
