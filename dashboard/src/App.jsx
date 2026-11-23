import React from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { useInsurer, insurers } from './context/InsurerContext';
import Overview from './pages/Overview';
import Claims from './pages/Claims';
import ClaimDetail from './pages/ClaimDetail';
import Analytics from './pages/Analytics';

export default function App() {
  const { selected, setSelected } = useInsurer();

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <h1>
            <span className="brand-dot" />
            InsureAI
          </h1>
          <span>Motor Claims Platform</span>
        </div>

        <div className="sidebar-label">Insurer</div>
        <div className="insurer-switcher">
          {insurers.map(ins => (
            <button
              key={ins.id}
              className={`insurer-btn ${selected === ins.id ? 'active' : ''}`}
              onClick={() => setSelected(ins.id)}
            >
              <span className="ins-dot" style={{ background: ins.color }} />
              {ins.short}
            </button>
          ))}
        </div>

        <div className="sidebar-divider" />
        <div className="sidebar-label">Navigate</div>

        <nav className="sidebar-nav">
          <NavLink to="/overview" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
            Overview
          </NavLink>
          <NavLink to="/claims" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            Claims
            <span className="link-badge">3</span>
          </NavLink>
          <NavLink to="/analytics" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
            Analytics
          </NavLink>
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-avatar">SA</div>
          <div>
            <div className="sidebar-user-name">Sreya Anil</div>
            <div className="sidebar-user-role">Investigator</div>
          </div>
        </div>
      </aside>

      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<Overview />} />
          <Route path="/claims" element={<Claims />} />
          <Route path="/claims/:id" element={<ClaimDetail />} />
          <Route path="/analytics" element={<Analytics />} />
        </Routes>
      </main>
    </div>
  );
}
