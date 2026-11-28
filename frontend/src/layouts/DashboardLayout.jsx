import { useState } from 'react';
import { Menu } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { BrandLogo } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export function DashboardLayout({ roleLabel, sidebarItems, children }) {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setSidebarOpen(false);
    navigate('/');
  };

  return (
    <div className="dashboard-shell">
      <Sidebar
        user={user}
        roleLabel={roleLabel}
        items={sidebarItems}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <div className="dashboard-main">
        <div className="dashboard-mobile-bar">
          <Link to="/">
            <BrandLogo />
          </Link>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ display: 'inline-flex' }}
            aria-label="Open dashboard menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
        </div>

        <main className="dashboard-content page-transition">{children}</main>
      </div>
    </div>
  );
}
