import { Home, LogOut, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { BrandLogo } from './StatusBadge';

export function Sidebar({
  user,
  roleLabel,
  items,
  isOpen,
  onClose,
  onLogout,
}) {
  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Dashboard navigation">
        <div className="sidebar-header">
          <Link to="/" onClick={onClose}>
            <BrandLogo />
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-role-tag">
          <div className="sidebar-role-label">{roleLabel}</div>
          <div className="sidebar-user-name">{user?.full_name}</div>
          <div className="sidebar-user-email">{user?.email}</div>
        </div>

        <nav className="sidebar-nav">
          {items.map((item) => {
            const Icon = item.icon;
            if (item.onClick) {
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`sidebar-link ${item.active ? 'active' : ''}`}
                  onClick={() => {
                    item.onClick();
                    onClose();
                  }}
                >
                  <Icon size={17} />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && (
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'var(--gold-muted)',
                        color: 'var(--gold-champagne)',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            }

            return (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onClose}
              >
                <Icon size={17} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 7px',
                      borderRadius: 999,
                      background: 'var(--gold-muted)',
                      color: 'var(--gold-champagne)',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Link to="/" className="sidebar-link" onClick={onClose}>
            <Home size={17} />
            <span>Public Home</span>
          </Link>
          <button type="button" className="sidebar-link" onClick={onLogout}>
            <LogOut size={17} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
