import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';

const STATUS_LABELS = ['Under review', 'Approved', 'Rejected', 'Documents requested', 'Submitted'];
const RISK_COLORS = { Low: 'var(--green)', Medium: 'var(--amber)', High: 'var(--coral)' };

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString() : '—';
}

function formatAmount(value) {
  const cents = parseCents(value);
  return cents === null || cents <= 0n ? 'Not provided' : formatCents(cents);
}

function parseCents(value) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const cents = BigInt(match[2]) * 100n + BigInt((match[3] || '').padEnd(2, '0'));
  return match[1] ? -cents : cents;
}

function formatCents(cents) {
  const rupees = (cents / 100n).toString();
  const lastThree = rupees.slice(-3);
  const leading = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${leading ? `${leading},` : ''}${lastThree}.${(cents % 100n).toString().padStart(2, '0')}`;
}

export default function Overview({ token }) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSummary(await apiRequest('/api/review/summary', token));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load the investigator overview.');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadSummary(); }, [loadSummary]);

  return (
    <div className="page">
      <div className="page-header">
        <div><h2>Investigator Overview</h2><p>Case totals and risk breakdown · investigator only</p></div>
        <button className="btn btn-outline" onClick={loadSummary} disabled={loading}>Refresh</button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {loading ? <div className="card loading-state">Loading overview…</div> : summary && <>
        <div className="kpi-strip">
          {Number.isFinite(summary.total_cases) && <div className="kpi-card"><div className="kpi-label">Total Cases</div><div className="kpi-value">{summary.total_cases}</div><div className="kpi-sub">All claim records</div></div>}
          {Number.isFinite(summary.priority_cases) && <div className="kpi-card"><div className="kpi-label">Priority Cases</div><div className="kpi-value" style={{ color: 'var(--coral)' }}>{summary.priority_cases}</div><div className="kpi-sub">High risk level</div></div>}
        </div>

        <div className="overview-grid">
          <section className="card">
            <div className="card-header"><h3>Cases by Status</h3><span className="investigator-only">Investigator-only data</span></div>
            <div className="card-body overview-count-list">
              {STATUS_LABELS.map(status => Number.isFinite(summary.cases_by_status?.[status]) && <div className="overview-count-row" key={status}>
                <span>{status}</span><strong>{summary.cases_by_status[status]}</strong>
              </div>)}
            </div>
          </section>
          <section className="card">
            <div className="card-header"><h3>Fraud Risk Level</h3><span className="investigator-only">Investigator only</span></div>
            <div className="card-body">
              {Number.isFinite(summary.scored_cases) && <p className="overview-note">Risk levels among {summary.scored_cases} scored cases.</p>}
              {['Low', 'Medium', 'High'].map(level => Number.isFinite(summary.fraud_risk_levels?.[level]) && <div className="overview-count-row" key={level}>
                <span className="risk-level-name"><span className="risk-level-dot" style={{ background: RISK_COLORS[level] }} />{level}</span>
                <strong style={{ color: RISK_COLORS[level] }}>{summary.fraud_risk_levels[level]}</strong>
              </div>)}
            </div>
          </section>
        </div>

        <section className="card recent-cases-card">
          <div className="card-header"><h3>Recent Cases</h3><button className="btn btn-outline" onClick={() => navigate('/claims')}>Review Queue</button></div>
          {summary.recent_cases?.length ? <div>
            {summary.recent_cases.map(item => <button type="button" className="queue-item recent-case" key={item.claim_id} onClick={() => navigate(`/claims/${item.claim_id}`)}>
              <span className={`queue-priority ${item.priority ? 'recent-priority' : 'recent-standard'}`} />
              <span className="queue-info">
                <span className="queue-title">Claim #{item.claim_id}<span className={`status-pill ${item.status === 'Approved' ? 'status-approved' : item.status === 'Rejected' ? 'status-rejected' : ''}`}>{item.status}</span>{item.priority && <span className="priority-badge priority-high">Priority</span>}</span>
                <span className="queue-meta">{item.vehicle_number || 'Vehicle unavailable'} · Incident {formatDate(item.incident_date)} · Claimed {formatAmount(item.claimed_amount)}{parseCents(item.claimed_amount) !== null && parseCents(item.sum_insured) !== null && parseCents(item.claimed_amount) > parseCents(item.sum_insured) ? ' · Exceeds sum insured' : ''}</span>
                {item.status === 'Approved' && <span className="queue-meta">Approved amount: {item.approved_amount ? formatAmount(item.approved_amount) : 'Breakdown unavailable for this decision'}</span>}
              </span>
            </button>)}
          </div> : <div className="empty-state"><p>No cases are available yet.</p></div>}
        </section>
      </>}
    </div>
  );
}
