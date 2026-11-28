import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { TripCard } from '../components/TripCard';
import { useAuth } from '../context/AuthContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { listMyBookings } from '../services/reservationService';
import { listTrips } from '../services/tripService';
import { getErrorMessage } from '../utils/errors';
import { toDateInputValue } from '../utils/formatters';

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [trips, setTrips] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [hideSoldOut, setHideSoldOut] = useState(false);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const [tripsData, bookingsData] = await Promise.all([listTrips(), listMyBookings()]);
      setTrips(Array.isArray(tripsData) ? tripsData : []);
      setBookings(Array.isArray(bookingsData) ? bookingsData : []);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(getErrorMessage(err, 'Unable to load customer dashboard data.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useAutoRefresh(() => loadDashboard({ silent: true }), 15000, true);

  const activeHoldsCount = useMemo(
    () => bookings.filter((b) => b.status === 'HELD').length,
    [bookings],
  );
  const confirmedCount = useMemo(
    () => bookings.filter((b) => b.status === 'CONFIRMED').length,
    [bookings],
  );
  const totalOpenSeats = useMemo(
    () => trips.reduce((sum, trip) => sum + (trip.available_seats || 0), 0),
    [trips],
  );

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trips.filter((trip) => {
      if (hideSoldOut && trip.available_seats <= 0) return false;
      if (dateFilter && toDateInputValue(trip.departure_time) !== dateFilter) return false;
      if (!q) return true;
      return (
        trip.title.toLowerCase().includes(q) ||
        trip.origin.toLowerCase().includes(q) ||
        trip.destination.toLowerCase().includes(q)
      );
    });
  }, [trips, searchQuery, dateFilter, hideSoldOut]);

  const sidebarItems = [
    { key: 'explore', label: 'Explore Trips', icon: Compass, to: '/dashboard', end: true },
    {
      key: 'holds',
      label: 'Active Holds',
      icon: Clock,
      to: '/my-bookings?tab=HELD',
      badge: activeHoldsCount,
    },
    {
      key: 'confirmed',
      label: 'Confirmed Bookings',
      icon: CheckCircle2,
      to: '/my-bookings?tab=CONFIRMED',
      badge: confirmedCount,
    },
    {
      key: 'bookings',
      label: 'My Bookings',
      icon: Ticket,
      to: '/my-bookings',
      badge: bookings.length,
    },
  ];

  return (
    <DashboardLayout roleLabel="Passenger Portal" sidebarItems={sidebarItems}>
      <div className="dash-header">
        <div>
          <span className="eyebrow">Live Coach Departures</span>
          <h1 className="dash-title">Welcome back, {user?.full_name}</h1>
        </div>

        <button
          type="button"
          className="btn btn-outline-gold btn-sm"
          onClick={() => loadDashboard({ silent: true })}
          disabled={loading || refreshing}
        >
          <RefreshCw size={15} />
          {refreshing ? 'Refreshing...' : 'Refresh Availability'}
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton variant="stats" count={4} />
      ) : (
        <div className="stats-grid">
          <div className="card card-gold stat-card">
            <span className="stat-label">Scheduled Trips</span>
            <span className="stat-value">{trips.length}</span>
          </div>
          <div className="card card-gold stat-card">
            <span className="stat-label">Live Open Seats</span>
            <span className="stat-value">{totalOpenSeats}</span>
          </div>
          <div className="card card-gold stat-card">
            <span className="stat-label">Active Holds</span>
            <span className="stat-value" style={{ color: 'var(--gold-primary)' }}>
              {activeHoldsCount}
            </span>
          </div>
          <div className="card card-gold stat-card">
            <span className="stat-label">Confirmed Bookings</span>
            <span className="stat-value" style={{ color: '#86efac' }}>
              {confirmedCount}
            </span>
          </div>
        </div>
      )}

      <div className="card filter-bar">
        <div className="field-input-wrap" style={{ flex: '1 1 240px' }}>
          <Search size={16} className="field-icon" />
          <input
            type="text"
            className="input input-with-icon"
            placeholder="Filter by trip title, origin, or destination..."
            aria-label="Filter trips"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="field-input-wrap" style={{ width: 190 }}>
          <Calendar size={16} className="field-icon" />
          <input
            type="date"
            className="input input-with-icon"
            aria-label="Filter by departure date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            color: 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={hideSoldOut}
            onChange={(e) => setHideSoldOut(e.target.checked)}
          />
          Available only
        </label>

        {(searchQuery || dateFilter || hideSoldOut) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSearchQuery('');
              setDateFilter('');
              setHideSoldOut(false);
            }}
          >
            Clear
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState
          title="Unable to load trips"
          message={error}
          onRetry={() => loadDashboard()}
        />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          title="No trips match your filters"
          description="Try clearing your search filters or refresh to check for newly published trips."
          action={
            <button
              type="button"
              className="btn btn-outline-gold btn-sm"
              onClick={() => {
                setSearchQuery('');
                setDateFilter('');
                setHideSoldOut(false);
              }}
            >
              Show All Trips
            </button>
          }
        />
      ) : (
        <div className="trips-grid">
          {filteredTrips.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              onReserve={(selected) => navigate(`/trips/${selected.id}/reserve`)}
            />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
