import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAdminAuth } from './AdminAuthContext';
import './admin.css';

export default function AdminLogin() {
  const { signIn, sendPasswordReset, adminUser, authError, isConfigured } = useAdminAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (adminUser) {
      navigate('/admin', { replace: true });
    }
  }, [adminUser, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    if (resetMode) {
      const { error } = await sendPasswordReset(email);
      setSubmitting(false);
      if (error) {
        setErrorMsg(error);
      } else {
        setSuccessMsg('Password reset instructions have been sent to your email if it is registered.');
      }
      return;
    }

    const { error } = await signIn(email, password);
    setSubmitting(false);
    if (error) {
      setErrorMsg(error);
    } else {
      navigate('/admin', { replace: true });
    }
  };

  return (
    <div
      className="admin-shell"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'linear-gradient(135deg, #324763 0%, #243449 100%)',
      }}
    >
      <div className="admin-card" style={{ maxWidth: '420px', width: '100%', padding: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <img
            src="/images/logo.png"
            alt="FLOWNERGY TECH"
            width="56"
            height="56"
            style={{ margin: '0 auto 0.75rem', display: 'block' }}
          />
          <h1 style={{ fontSize: '1.35rem', color: '#324763', margin: '0 0 0.25rem' }}>
            FLOWNERGY Admin CMS
          </h1>
          <p style={{ fontSize: '0.88rem', color: '#64748B', margin: 0 }}>
            {resetMode ? 'Reset your admin password' : 'Sign in with your authorized admin account'}
          </p>
        </div>

        {!isConfigured && (
          <div className="admin-alert admin-alert-error">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>
              Supabase environment variables are not configured yet (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`).
            </span>
          </div>
        )}

        {(errorMsg || authError) && (
          <div className="admin-alert admin-alert-error">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg || authError}</span>
          </div>
        )}

        {successMsg && (
          <div className="admin-alert admin-alert-success">
            <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="admin-label" htmlFor="admin-email">
              Admin Email
            </label>
            <div style={{ position: 'relative' }}>
              <Mail
                size={16}
                color="#64748B"
                style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                id="admin-email"
                type="email"
                required
                className="admin-input"
                style={{ paddingLeft: '2.25rem' }}
                placeholder="info@flownergytech.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
          </div>

          {!resetMode && (
            <div>
              <label className="admin-label" htmlFor="admin-password">
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={16}
                  color="#64748B"
                  style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  id="admin-password"
                  type="password"
                  required
                  className="admin-input"
                  style={{ paddingLeft: '2.25rem' }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="admin-btn admin-btn-primary"
            style={{ width: '100%', padding: '0.7rem', marginTop: '0.25rem' }}
          >
            {submitting ? 'Please wait...' : resetMode ? 'Send Password Reset Email' : 'Sign In to Dashboard'}
          </button>
        </form>

        <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem' }}>
          <button
            type="button"
            onClick={() => {
              setResetMode(!resetMode);
              setErrorMsg('');
              setSuccessMsg('');
            }}
            style={{ background: 'none', border: 'none', color: '#324763', cursor: 'pointer', fontWeight: 600 }}
          >
            {resetMode ? 'Back to Sign In' : 'Forgot password?'}
          </button>

          <a
            href="/"
            style={{ color: '#64748B', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <ArrowLeft size={14} />
            Public Site
          </a>
        </div>
      </div>
    </div>
  );
}
