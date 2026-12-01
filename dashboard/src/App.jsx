import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { apiRequest } from './api';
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
      const result = await apiRequest('/api/auth/login', null, {
        method: 'POST', body: JSON.stringify({ email, password }),
      });
      if (result.user?.role !== 'investigator') {
        setError('This dashboard is available to investigator accounts only.');
        return;
      }
      onLogin(result.access_token, result.user);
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
        <button className="notif-panel-close" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="notif-panel-body">
        {cases.length === 0 ? (
          <p className="notif-panel-empty">No recent activity.</p>
        ) : cases.map((c, i) => (
          <div className="notif-panel-item" key={c.claim_id || i} onClick={() => { onSelect(c.claim_id); onClose(); }}>
            <span className={`notif-panel-dot ${c.is_priority ? 'recent-priority' : 'recent-standard'}`} />
            <div className="notif-panel-text">
              <div className="notif-panel-title">Claim #{c.claim_id}</div>
              <div className="notif-panel-desc">{c.status} · {c.risk_level || 'Unknown'} risk</div>
              <div className="notif-panel-time">{c.vehicle_number}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(() => {
    const token = sessionStorage.getItem('insureai-investigator-token');
    try {
      const user = JSON.parse(sessionStorage.getItem('insureai-investigator-user') || 'null');
      return token && user?.role === 'investigator' ? { token, user } : null;
    } catch {
      return null;
    }
  });
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('insureai-theme') === 'dark');
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentCases, setRecentCases] = useState([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    localStorage.setItem('insureai-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const loadRecentCases = useCallback(async () => {
    if (!session) return;
    try {
      const data = await apiRequest('/api/claims/overview', session.token);
      setRecentCases(data.recent_cases || []);
    } catch { /* silent */ }
  }, [session]);

  useEffect(() => { loadRecentCases(); }, [loadRecentCases]);

  function logout() {
    sessionStorage.removeItem('insureai-investigator-token');
    sessionStorage.removeItem('insureai-investigator-user');
    setSession(null);
  }

  useEffect(() => {
    window.addEventListener('insureai-auth-expired', logout);
    return () => window.removeEventListener('insureai-auth-expired', logout);
  }, []);

  function login(token, user) {
    sessionStorage.setItem('insureai-investigator-token', token);
    sessionStorage.setItem('insureai-investigator-user', JSON.stringify(user));
    setSession({ token, user });
  }

  const navigate = useNavigate();

  if (!session) return <Login onLogin={login} />;

  const pendingCount = recentCases.filter(c => c.status === 'Under review' || c.status === 'Pending').length;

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
          <button className="notif-bell" type="button" onClick={() => setNotifOpen(o => !o)} aria-label="Notifications" title="Notifications">
            &#128276;
            {pendingCount > 0 && <span className="notif-bell-dot" />}
          </button>
          <button className="theme-toggle" type="button" onClick={() => setDarkMode(d => !d)} aria-label="Toggle theme" title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            {darkMode ? '☀' : '☾'}
          </button>
        </div>
        <div className="sidebar-user">
          <div className="sidebar-avatar">{session.user.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</div>
          <div className="sidebar-user-details"><div className="sidebar-user-name">{session.user.name}</div><div className="sidebar-user-role">Investigator</div></div>
          <button className="logout-btn" type="button" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} cases={recentCases} onSelect={(id) => navigate(`/claims/${id}`)} />
      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<Overview token={session.token} />} />
          <Route path="/claims" element={<Claims token={session.token} />} />
          <Route path="/claims/:id" element={<ClaimDetail token={session.token} />} />
          <Route path="*" element={<Navigate to="/claims" replace />} />
        </Routes>
      </main>
    </div>
  );
}
