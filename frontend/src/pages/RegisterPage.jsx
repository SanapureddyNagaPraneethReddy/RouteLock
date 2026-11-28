import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import luxuryCoachHero from '../assets/luxury-coach-hero.jpg';
import { BrandLogo } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/errors';

export function RegisterPage() {
  const { register, isAuthenticated, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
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

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        role,
      });
      toast.success(`Account created for ${createdUser.full_name}.`, 'Welcome to RouteLock');
      navigate(createdUser.role === 'organiser' ? '/organiser' : '/dashboard', {
        replace: true,
      });
    } catch (err) {
      setFormError(getErrorMessage(err, 'Registration failed. Please check your details.'));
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
            Role-Based Access
          </span>
          <h1 className="font-display" style={{ fontSize: 40, marginTop: 12 }}>
            Join RouteLock as a passenger or trip organiser.
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 14 }}>
            Customers can reserve and manage coach bookings in real time. Organisers can publish
            routes and monitor exact inventory reconciliation.
          </p>
        </div>

        <div className="auth-showcase-content" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Server-enforced ownership and role permissions on every request.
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
            Create Account
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 6, marginBottom: 20 }}>
            Select your account role and begin booking or managing routes.
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 15 }} noValidate>
            {formError && (
              <div className="auth-alert" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{formError}</span>
              </div>
            )}

            <div className="field">
              <span className="field-label">Account Role</span>
              <div className="role-selector" role="radiogroup" aria-label="Account Role">
                <button
                  type="button"
                  role="radio"
                  aria-checked={role === 'customer'}
                  className={`role-option ${role === 'customer' ? 'selected' : ''}`}
                  onClick={() => setRole('customer')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    <User size={15} style={{ color: 'var(--gold-primary)' }} />
                    Customer
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Reserve &amp; manage seats
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={role === 'organiser'}
                  className={`role-option ${role === 'organiser' ? 'selected' : ''}`}
                  onClick={() => setRole('organiser')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    <Briefcase size={15} style={{ color: 'var(--gold-primary)' }} />
                    Organiser
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Publish trips &amp; inventory
                  </span>
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reg-name">
                Full Name
              </label>
              <div className="field-input-wrap">
                <User size={16} className="field-icon" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  className="input input-with-icon"
                  placeholder="Alex Mercer"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reg-email">
                Email Address
              </label>
              <div className="field-input-wrap">
                <Mail size={16} className="field-icon" />
                <input
                  id="reg-email"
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
              <label className="field-label" htmlFor="reg-password">
                Password
              </label>
              <div className="field-input-wrap">
                <Lock size={16} className="field-icon" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input input-with-icon input-with-action"
                  placeholder="Minimum 8 characters"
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
              <span className="field-hint">Must be at least 8 characters.</span>
            </div>

            <button
              type="submit"
              className="btn btn-gold btn-lg"
              disabled={submitting}
              style={{ width: '100%', marginTop: 4 }}
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p
            style={{
              textAlign: 'center',
              fontSize: 13,
              color: 'var(--text-secondary)',
              marginTop: 20,
            }}
          >
            Already registered?{' '}
            <Link to="/login" style={{ color: 'var(--gold-primary)', fontWeight: 600 }}>
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
