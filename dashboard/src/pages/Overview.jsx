import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const STATUS_LABELS = ['Under review', 'Approved', 'Rejected', 'Documents requested', 'Submitted'];
const STATUS_COLORS = { 'Under review': 'var(--blue)', Approved: 'var(--green)', Rejected: 'var(--coral)', 'Documents requested': 'var(--amber)', Submitted: 'var(--text-muted)' };
const RISK_COLORS = { Low: 'var(--green)', Medium: 'var(--amber)', High: 'var(--coral)' };
const PIE_COLORS = ['#16A34A', '#D97706', '#E5484D'];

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

function activityFromCases(cases) {
  if (!cases?.length) return [];
  return cases.map(c => {
    let dotClass = 'info';
    let action = `Claim #${c.claim_id}`;
    if (c.status === 'Approved') { dotClass = 'success'; action += ' approved'; }
    else if (c.status === 'Rejected') { dotClass = 'danger'; action += ' rejected'; }
    else if (c.status === 'Documents requested') { dotClass = 'alert'; action += ' — docs requested'; }
    else { dotClass = c.priority ? 'alert' : 'new'; action += ` ${c.status.toLowerCase()}`; }
    return { dotClass, action, detail: `${c.vehicle_number || 'Vehicle N/A'} · ${formatAmount(c.claimed_amount)}`, time: formatDate(c.incident_date), id: c.claim_id };
  });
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

  const approvedCount = summary?.cases_by_status?.Approved || 0;
  const rejectedCount = summary?.cases_by_status?.Rejected || 0;
  const resolvedCount = approvedCount + rejectedCount;
  const approvalRate = resolvedCount > 0 ? Math.round((approvedCount / resolvedCount) * 100) : null;
  const underReview = summary?.cases_by_status?.['Under review'] || 0;

  const statusChartData = summary ? STATUS_LABELS
    .filter(s => summary.cases_by_status?.[s] > 0)
    .map(s => ({ name: s, value: summary.cases_by_status[s], fill: STATUS_COLORS[s] })) : [];

  const riskChartData = summary ? ['Low', 'Medium', 'High']
    .filter(l => summary.fraud_risk_levels?.[l] > 0)
    .map(l => ({ name: l, value: summary.fraud_risk_levels[l] })) : [];

  const activity = activityFromCases(summary?.recent_cases);

  return (
    <div className="page">
      <div className="page-header">
        <div><h2>Investigator Overview</h2><p>Case totals and risk breakdown · investigator only</p></div>
        <button className="btn btn-outline" onClick={loadSummary} disabled={loading}>Refresh</button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {loading ? <div className="card loading-state">Loading overview…</div> : summary && <>
        <div className="kpi-strip">
          <div className="kpi-card"><div className="kpi-label">Total Cases</div><div className="kpi-value">{summary.total_cases}</div><div className="kpi-sub">All claim records</div></div>
          <div className="kpi-card"><div className="kpi-label">Priority Cases</div><div className="kpi-value" style={{ color: 'var(--coral)' }}>{summary.priority_cases}</div><div className="kpi-sub">High risk level</div></div>
          <div className="kpi-card"><div className="kpi-label">Under Review</div><div className="kpi-value" style={{ color: 'var(--blue)' }}>{underReview}</div><div className="kpi-sub">Awaiting decision</div></div>
          <div className="kpi-card"><div className="kpi-label">Approval Rate</div><div className="kpi-value" style={{ color: 'var(--green)' }}>{approvalRate !== null ? `${approvalRate}%` : '—'}</div><div className="kpi-sub">{resolvedCount} resolved</div></div>
        </div>

        <div className="overview-grid">
          <section className="card">
            <div className="card-header"><h3>Cases by Status</h3><span className="investigator-only">Investigator-only data</span></div>
            <div className="card-body">
              {statusChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={statusChartData} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => [v, 'Cases']} contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid var(--border)' }} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={18}>
                      {statusChartData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <div className="empty-state"><p>No status data available.</p></div>}
              <div className="overview-count-list" style={{ marginTop: 8 }}>
                {STATUS_LABELS.map(status => Number.isFinite(summary.cases_by_status?.[status]) && <div className="overview-count-row" key={status}>
                  <span>{status}</span><strong>{summary.cases_by_status[status]}</strong>
                </div>)}
              </div>
            </div>
          </section>
          <section className="card">
            <div className="card-header"><h3>Fraud Risk Level</h3><span className="investigator-only">Investigator only</span></div>
            <div className="card-body">
              {riskChartData.length > 0 ? (
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={riskChartData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                        {riskChartData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => [v, 'Cases']} contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid var(--border)' }} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : null}
              {Number.isFinite(summary.scored_cases) && <p className="overview-note" style={{ marginTop: 8 }}>Risk levels among {summary.scored_cases} scored cases.</p>}
              {['Low', 'Medium', 'High'].map(level => Number.isFinite(summary.fraud_risk_levels?.[level]) && <div className="overview-count-row" key={level}>
                <span className="risk-level-name"><span className="risk-level-dot" style={{ background: RISK_COLORS[level] }} />{level}</span>
                <strong style={{ color: RISK_COLORS[level] }}>{summary.fraud_risk_levels[level]}</strong>
              </div>)}
            </div>
          </section>
        </div>

        <div className="overview-grid">
          <section className="card recent-cases-card" style={{ marginTop: 0 }}>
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

          <section className="card" style={{ marginTop: 0 }}>
            <div className="card-header"><h3>Recent Activity</h3></div>
            <div className="card-body">
              {activity.length > 0 ? activity.map((a, i) => (
                <div className="activity-item" key={i} style={{ cursor: 'pointer' }} onClick={() => navigate(`/claims/${a.id}`)}>
                  <span className={`activity-dot ${a.dotClass}`} />
                  <div>
                    <div className="activity-action">{a.action}</div>
                    <div className="activity-detail">{a.detail}</div>
                    <div className="activity-time">{a.time}</div>
                  </div>
                </div>
              )) : <div className="empty-state"><p>No recent activity.</p></div>}
            </div>
          </section>
        </div>
      </>}
    </div>
  );
}
