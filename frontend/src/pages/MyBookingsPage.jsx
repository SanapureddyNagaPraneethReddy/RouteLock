import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Compass,
  PlusCircle,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookingCard } from '../components/BookingCard';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { DashboardLayout } from '../layouts/DashboardLayout';
import {
  cancelReservation,
  confirmReservation,
  listMyBookings,
} from '../services/reservationService';
import { getErrorMessage } from '../utils/errors';
import { getOrCreateConfirmIdempotencyKey } from '../utils/idempotency';

const BOOKING_TABS = [
  { key: 'ALL', label: 'All Bookings' },
  { key: 'HELD', label: 'Active Holds' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'EXPIRED', label: 'Expired' },
];

export function MyBookingsPage() {
  const { user, isOrganiser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') || 'ALL').toUpperCase();
  const activeTab = BOOKING_TABS.some((t) => t.key === initialTab) ? initialTab : 'ALL';

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const loadBookings = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const data = await listMyBookings();
      setBookings(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(getErrorMessage(err, 'Unable to load your bookings.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useAutoRefresh(() => loadBookings({ silent: true }), 15000, true);

  const tabCounts = useMemo(() => {
    const counts = { ALL: bookings.length, HELD: 0, CONFIRMED: 0, CANCELLED: 0, EXPIRED: 0 };
    for (const item of bookings) {
      if (counts[item.status] !== undefined) {
        counts[item.status] += 1;
      }
    }
    return counts;
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    if (activeTab === 'ALL') return bookings;
    return bookings.filter((b) => b.status === activeTab);
  }, [bookings, activeTab]);

  const handleConfirm = async (reservation) => {
    if (!user || busyId) return;
    setBusyId(reservation.id);
    const { key } = getOrCreateConfirmIdempotencyKey(user.id, reservation.id);
    try {
      const confirmed = await confirmReservation(reservation.id, key);
      toast.success('Reservation confirmed successfully.', 'Booking Confirmed');
      await loadBookings({ silent: true });
      navigate(`/bookings/${confirmed.id}/confirmed`, {
        state: { reservation: confirmed },
      });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to confirm booking.'), 'Confirmation Failed');
      await loadBookings({ silent: true });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget || busyId) return;
    setBusyId(cancelTarget.id);
    try {
      await cancelReservation(cancelTarget.id);
      toast.info('Reservation cancelled and seats returned to inventory.', 'Cancelled');
      setCancelTarget(null);
      await loadBookings({ silent: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to cancel reservation.'), 'Cancellation Failed');
      setCancelTarget(null);
      await loadBookings({ silent: true });
    } finally {
      setBusyId(null);
    }
  };

  const sidebarItems = isOrganiser
    ? [
        { key: 'overview', label: 'Organiser Overview', icon: Compass, to: '/organiser' },
        { key: 'bookings', label: 'My Bookings', icon: Ticket, to: '/my-bookings', end: true },
      ]
    : [
        { key: 'explore', label: 'Explore Trips', icon: Compass, to: '/dashboard', end: true },
        {
          key: 'holds',
          label: 'Active Holds',
          icon: Clock,
          onClick: () => setSearchParams({ tab: 'HELD' }),
          active: activeTab === 'HELD',
          badge: tabCounts.HELD,
        },
        {
          key: 'confirmed',
          label: 'Confirmed Bookings',
          icon: CheckCircle2,
          onClick: () => setSearchParams({ tab: 'CONFIRMED' }),
          active: activeTab === 'CONFIRMED',
          badge: tabCounts.CONFIRMED,
        },
        {
          key: 'all',
          label: 'My Bookings',
          icon: Ticket,
          onClick: () => setSearchParams({}),
          active: activeTab === 'ALL',
          badge: tabCounts.ALL,
        },
      ];

  return (
    <DashboardLayout
      roleLabel={isOrganiser ? 'Organiser & Bookings' : 'Passenger Portal'}
      sidebarItems={sidebarItems}
    >
      <div className="dash-header">
        <div>
          <span className="eyebrow">Reservation Ledger</span>
          <h1 className="dash-title">My Bookings</h1>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline-gold btn-sm"
            onClick={() => loadBookings({ silent: true })}
            disabled={loading || refreshing}
          >
            <RefreshCw size={15} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <Link to={isOrganiser ? '/organiser' : '/dashboard'} className="btn btn-gold btn-sm">
            <PlusCircle size={15} />
            Book New Trip
          </Link>
        </div>
      </div>

      <div className="tabs-row" role="tablist" aria-label="Filter bookings by status">
        {BOOKING_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`tab-pill ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() =>
              tab.key === 'ALL'
                ? setSearchParams({})
                : setSearchParams({ tab: tab.key })
            }
          >
            {tab.label} ({tabCounts[tab.key] ?? 0})
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSkeleton count={3} />
      ) : error ? (
        <ErrorState
          title="Could not load your bookings"
          message={error}
          onRetry={() => loadBookings()}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={activeTab === 'ALL' ? 'No bookings yet' : `No ${activeTab.toLowerCase()} bookings`}
          description="Explore available coach departures to reserve seats with a 120-second lock."
          action={
            <Link to={isOrganiser ? '/organiser' : '/dashboard'} className="btn btn-gold btn-sm">
              Explore Trips
            </Link>
          }
        />
      ) : (
        <div style={{ display: 'grid', gap: 18 }}>
          {filteredBookings.map((reservation) => (
            <BookingCard
              key={reservation.id}
              reservation={reservation}
              isBusy={busyId === reservation.id}
              onConfirm={handleConfirm}
              onCancel={(target) => setCancelTarget(target)}
              onExpire={() => loadBookings({ silent: true })}
              onViewConfirmation={(res) =>
                navigate(`/bookings/${res.id}/confirmed`, { state: { reservation: res } })
              }
            />
          ))}
        </div>
      )}

      <ConfirmationModal
        open={Boolean(cancelTarget)}
        title={cancelTarget?.status === 'HELD' ? 'Cancel Seat Hold?' : 'Cancel Confirmed Booking?'}
        description="Cancelling will immediately release your reserved seats back into live trip availability."
        confirmLabel="Yes, Cancel"
        confirmVariant="danger"
        loading={Boolean(cancelTarget && busyId === cancelTarget.id)}
        onConfirm={handleCancelConfirm}
        onCancel={() => setCancelTarget(null)}
      />
    </DashboardLayout>
  );
}
