import { useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import luxuryCoachHero from '../assets/luxury-coach-hero.jpg';
import { BrandLogo } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/errors';

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  if (isAuthenticated) {
    const dest = user?.role === 'organiser' ? '/organiser' : '/dashboard';
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setFormError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ email: trimmedEmail, password });
      toast.success(`Welcome back, ${signedInUser.full_name}.`, 'Signed In');
      const requestedFrom = location.state?.from;
      const defaultPath = signedInUser.role === 'organiser' ? '/organiser' : '/dashboard';
      navigate(requestedFrom || defaultPath, { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err, 'Sign in failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-showcase">
        <img
          src={luxuryCoachHero}
          alt=""
          className="auth-showcase-bg"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="auth-showcase-overlay" />

        <div className="auth-showcase-content">
          <Link to="/">
            <BrandLogo />
          </Link>
        </div>

        <div className="auth-showcase-content" style={{ maxWidth: 460 }}>
          <span className="eyebrow">
            <ShieldCheck size={15} />
            Guaranteed Reservations
          </span>
          <h1 className="font-display" style={{ fontSize: 40, marginTop: 12 }}>
            Executive coach travel, locked with precision.
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 14 }}>
            Sign in to hold seats for 120 seconds, confirm bookings idempotently, or manage
            organiser departures and live PostgreSQL inventory reconciliation.
          </p>
        </div>

        <div className="auth-showcase-content" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Protected by Argon2 password hashing &amp; signed HS256 JWT sessions.
        </div>
      </div>

      <div className="auth-form-pane">
        <div className="card card-gold auth-card">
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              color: 'var(--text-secondary)',
              marginBottom: 18,
            }}
          >
            <ArrowLeft size={14} />
            Back to Home
          </Link>

          <h2 className="font-display" style={{ fontSize: 28 }}>
            Welcome Back
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6, marginBottom: 22 }}>
            Sign in to your RouteLock customer or organiser account.
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }} noValidate>
            {formError && (
              <div className="auth-alert" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{formError}</span>
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="login-email">
                Email Address
              </label>
              <div className="field-input-wrap">
                <Mail size={16} className="field-icon" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  className="input input-with-icon"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <div className="field-input-wrap">
                <Lock size={16} className="field-icon" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input input-with-icon input-with-action"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="field-action"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-gold btn-lg"
              disabled={submitting}
              style={{ width: '100%', marginTop: 4 }}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p
            style={{
              textAlign: 'center',
              fontSize: 13,
              color: 'var(--text-secondary)',
              marginTop: 22,
            }}
          >
            New to RouteLock?{' '}
            <Link to="/register" style={{ color: 'var(--gold-primary)', fontWeight: 600 }}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
