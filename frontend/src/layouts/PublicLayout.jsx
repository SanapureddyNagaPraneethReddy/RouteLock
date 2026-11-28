import { Link, Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { BrandLogo } from '../components/StatusBadge';

export function PublicLayout() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <main style={{ flex: 1 }} className="page-transition">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div>
              <BrandLogo />
              <p
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: 14,
                  marginTop: 14,
                  maxWidth: 360,
                }}
              >
                Executive coach travel engineered around transactional seat locking, deterministic
                confirmation, and live PostgreSQL inventory reconciliation.
              </p>
            </div>

            <div>
              <div className="footer-heading">Platform</div>
              <div className="footer-links">
                <Link to="/">Home</Link>
                <a href="/#explore-trips">Explore Trips</a>
                <a href="/#how-it-works">How It Works</a>
                <Link to="/my-bookings">My Bookings</Link>
              </div>
            </div>

            <div>
              <div className="footer-heading">Access</div>
              <div className="footer-links">
                <Link to="/login">Sign In</Link>
                <Link to="/register">Create Account</Link>
                <Link to="/dashboard">Customer Dashboard</Link>
                <Link to="/organiser">Organiser Console</Link>
              </div>
            </div>
          </div>

          <div className="footer-bottom">
            <span>&copy; {new Date().getFullYear()} RouteLock Coach Reservations</span>
            <span>Backed by FastAPI &amp; PostgreSQL Row-Level Locking</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
