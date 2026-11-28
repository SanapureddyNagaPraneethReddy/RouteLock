import { useState } from 'react';
import { LayoutDashboard, LogOut, Menu, User, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './StatusBadge';

export function Navbar() {
  const { isAuthenticated, user, isOrganiser, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const dashboardPath = isOrganiser ? '/organiser' : '/dashboard';

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" onClick={() => setMobileOpen(false)} aria-label="RouteLock Home">
          <BrandLogo />
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Home
          </NavLink>
          <a href="/#explore-trips" className="nav-link">
            Explore Trips
          </a>
          <NavLink
            to="/my-bookings"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            My Bookings
          </NavLink>
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <span className="nav-user-pill">
                <User size={14} />
                {user?.full_name}
              </span>
              <Link to={dashboardPath} className="btn btn-outline-gold btn-sm">
                <LayoutDashboard size={15} />
                {isOrganiser ? 'Organiser Console' : 'Dashboard'}
              </Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                <LogOut size={15} />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Login
              </Link>
              <Link to="/register" className="btn btn-gold btn-sm">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `mobile-drawer-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            Home
          </NavLink>
          <a
            href="/#explore-trips"
            className="mobile-drawer-link"
            onClick={() => setMobileOpen(false)}
          >
            Explore Trips
          </a>
          <NavLink
            to="/my-bookings"
            className={({ isActive }) => `mobile-drawer-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
          >
            My Bookings
          </NavLink>

          <div className="mobile-drawer-actions">
            {isAuthenticated ? (
              <>
                <Link
                  to={dashboardPath}
                  className="btn btn-gold"
                  onClick={() => setMobileOpen(false)}
                >
                  <LayoutDashboard size={16} />
                  {isOrganiser ? 'Organiser Console' : 'Dashboard'}
                </Link>
                <button type="button" className="btn btn-ghost" onClick={handleLogout}>
                  <LogOut size={16} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="btn btn-outline-gold"
                  onClick={() => setMobileOpen(false)}
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="btn btn-gold"
                  onClick={() => setMobileOpen(false)}
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
