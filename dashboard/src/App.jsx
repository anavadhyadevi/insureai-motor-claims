import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { apiRequest, configureCsrfToken } from './api';
import Claims from './pages/Claims';
import ClaimDetail from './pages/ClaimDetail';
import Overview from './pages/Overview';

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await apiRequest('/api/auth/dashboard-login', null, {
        method: 'POST', body: JSON.stringify({ email, password }),
      });
      if (!['investigator', 'admin'].includes(result.user?.role)) {
        setError('This dashboard is available to investigator accounts only.');
        return;
      }
      configureCsrfToken(result.csrf_token);
      onLogin(result.user);
    } catch (requestError) {
      setError(requestError.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="sidebar-brand"><h1><span className="brand-dot" />InsureAI</h1><span>Motor Claims Platform</span></div>
        <h2>Investigator sign in</h2>
        <p>Sign in with your investigator account to review claims.</p>
        <label>Email<input autoComplete="username" type="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label>Password<input autoComplete="current-password" type="password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <button className="btn btn-teal" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}

function NotificationPanel({ open, onClose, cases, onSelect }) {
  return (
    <div className={`notif-panel ${open ? 'open' : ''}`}>
      <div className="notif-panel-header">
        <h3>Notifications</h3>
        <button className="notif-panel-close" type="button" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="notif-panel-body">
        {cases.length === 0 ? (
          <p className="notif-panel-empty">No recent activity.</p>
        ) : cases.map((item, index) => (
          <div className="notif-panel-item" key={item.claim_id || index}
            onClick={() => { onSelect(item.claim_id); onClose(); }}>
            <span className={`notif-panel-dot ${item.is_priority ? 'recent-priority' : 'recent-standard'}`} />
            <span className="notif-panel-text">
              <span className="notif-panel-title">Claim #{item.claim_id}</span>
              <span className="notif-panel-desc">{item.status}{item.risk_level ? ` · ${item.risk_level} risk` : ''}</span>
              <span className="notif-panel-time">{item.vehicle_number}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('insureai-theme') === 'dark');
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentCases, setRecentCases] = useState([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('insureai-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  function clearSession() {
    configureCsrfToken(null);
    setSession(null);
  }

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const [user, csrf] = await Promise.all([
          apiRequest('/api/auth/me'), apiRequest('/api/auth/csrf'),
        ]);
        if (active && ['investigator', 'admin'].includes(user.role)) {
          configureCsrfToken(csrf.csrf_token);
          setSession({ user });
        }
      } catch { /* A missing or expired cookie leaves the sign-in form available. */ }
    }
    restore();
    window.addEventListener('insureai-auth-expired', clearSession);
    return () => {
      active = false;
      window.removeEventListener('insureai-auth-expired', clearSession);
    };
  }, []);

  const loadRecentCases = useCallback(async () => {
    if (!session) return;
    try {
      const summary = await apiRequest('/api/review/summary');
      const cases = await Promise.all((summary.recent_cases || []).map(async item => {
        try {
          const review = await apiRequest(`/api/review/${item.claim_id}/decision`);
          return { ...item, risk_level: review.risk_level || null };
        } catch {
          return { ...item, risk_level: null };
        }
      }));
      setRecentCases(cases);
    } catch { /* The notification panel can stay empty if summary data is unavailable. */ }
  }, [session]);

  useEffect(() => { loadRecentCases(); }, [loadRecentCases]);

  async function logout() {
    try { await apiRequest('/api/auth/logout', null, { method: 'POST' }); } catch { /* Expired cookies are cleared locally. */ }
    clearSession();
  }

  function login(user) {
    setSession({ user });
  }

  const navigate = useNavigate();

  if (!session) return <Login onLogin={login} />;

  const pendingCount = recentCases.filter(item => item.status === 'Under review' || item.status === 'Pending').length;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-brand"><h1><span className="brand-dot" />InsureAI</h1><span>Motor Claims Platform</span></div>
        <div className="sidebar-divider" />
        <div className="sidebar-label">Investigator</div>
        <nav className="sidebar-nav">
          <NavLink to="/overview" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
            Overview
          </NavLink>
          <NavLink to="/claims" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            Review Queue
          </NavLink>
        </nav>
        <div className="sidebar-actions">
          <button className="notif-bell" type="button" onClick={() => setNotifOpen(open => !open)} aria-label="Notifications" title="Notifications">
            &#128276;
            {pendingCount > 0 && <span className="notif-bell-dot" />}
          </button>
          <button className="theme-toggle" type="button" onClick={() => setDarkMode(dark => !dark)} aria-label="Toggle theme" title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            {darkMode ? '☀' : '☾'}
          </button>
        </div>
        <div className="sidebar-user">
          <div className="sidebar-avatar">{session.user.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</div>
          <div className="sidebar-user-details"><div className="sidebar-user-name">{session.user.name}</div><div className="sidebar-user-role">Investigator</div></div>
          <button className="logout-btn" type="button" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} cases={recentCases}
        onSelect={claimId => navigate(`/claims/${claimId}`)} />
      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<Overview />} />
          <Route path="/claims" element={<Claims />} />
          <Route path="/claims/:id" element={<ClaimDetail />} />
          <Route path="*" element={<Navigate to="/claims" replace />} />
        </Routes>
      </main>
    </div>
  );
}
