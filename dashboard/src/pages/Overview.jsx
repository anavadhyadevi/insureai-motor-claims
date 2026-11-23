import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useInsurer, insurers, matchInsurer } from '../context/InsurerContext';
import { claims, stats, monthlyTrends, riskDistribution, recentActivity } from '../data/mockData';

const fmt = (n) => n.toLocaleString('en-IN');

const priorityColors = {
  critical: '#E5484D',
  high: '#E5484D',
  medium: '#D97706',
  low: '#16A34A',
};

export default function Overview() {
  const navigate = useNavigate();
  const { selected } = useInsurer();
  const currentInsurer = insurers.find(i => i.id === selected);

  const filtered = useMemo(() => claims.filter(c => matchInsurer(c, selected)), [selected]);

  const myClaims = filtered
    .filter(c => c.assignedTo === 'You' && (c.status === 'pending' || c.status === 'flagged'))
    .sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return (order[a.priority] ?? 4) - (order[b.priority] ?? 4);
    });

  const pendingCount = filtered.filter(c => c.status === 'pending' || c.status === 'flagged').length;
  const flaggedCount = filtered.filter(c => c.status === 'flagged' || c.fraud.risk === 'high').length;
  const approvedCount = filtered.filter(c => c.status === 'approved').length;
  const totalCost = filtered.reduce((s, c) => s + c.damage.estimatedCost, 0);

  const riskData = useMemo(() => {
    const low = filtered.filter(c => c.fraud.risk === 'low').length;
    const med = filtered.filter(c => c.fraud.risk === 'medium').length;
    const high = filtered.filter(c => c.fraud.risk === 'high').length;
    return [
      { name: 'Low', value: low, color: '#16A34A' },
      { name: 'Medium', value: med, color: '#D97706' },
      { name: 'High', value: high, color: '#E5484D' },
    ].filter(d => d.value > 0);
  }, [filtered]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2>
            {selected === 'all' ? 'Dashboard' : currentInsurer.name}
          </h2>
          <p>
            {filtered.length} claims &middot; {pendingCount} need review &middot; {flaggedCount} flagged
          </p>
        </div>
        <button className="btn btn-outline" onClick={() => navigate('/claims')}>View all claims</button>
      </div>

      {/* KPI strip */}
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Total Claims</div>
          <div className="kpi-value">{filtered.length}</div>
          <div className="kpi-sub">{selected === 'all' ? 'Across all insurers' : currentInsurer.name}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Review</div>
          <div className="kpi-value" style={{ color: 'var(--blue)' }}>{pendingCount}</div>
          <div className="kpi-sub">Awaiting investigator action</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Flagged for Fraud</div>
          <div className="kpi-value" style={{ color: 'var(--coral)' }}>{flaggedCount}</div>
          <div className="kpi-sub">AI score above threshold</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Claim Value</div>
          <div className="kpi-value" style={{ fontSize: 22 }}>Rs {fmt(totalCost)}</div>
          <div className="kpi-sub">Estimated damage costs</div>
        </div>
      </div>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>

        {/* Priority Queue */}
        <div className="card">
          <div className="card-header">
            <h3>Your Queue</h3>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{myClaims.length} assigned to you</span>
          </div>
          {myClaims.length === 0 ? (
            <div className="empty-state">
              <p>No pending claims assigned to you{selected !== 'all' ? ` for ${currentInsurer.short}` : ''}</p>
            </div>
          ) : (
            myClaims.map(c => (
              <div className="queue-item" key={c.id} onClick={() => navigate(`/claims/${c.id}`)}>
                <div className="queue-priority" style={{ background: priorityColors[c.priority] }} />
                <div className="queue-info">
                  <div className="queue-title">
                    {c.id}
                    <span className={`badge badge-${c.status}`}>{c.status}</span>
                  </div>
                  <div className="queue-meta">
                    {c.customer.name} &middot; {c.vehicle.make} {c.vehicle.model} &middot; Rs {c.damage.estimatedCost.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="queue-right">
                  <div className="queue-score" style={{ color: c.fraud.risk === 'high' ? 'var(--coral)' : c.fraud.risk === 'medium' ? 'var(--amber)' : 'var(--green)' }}>
                    {Math.round(c.fraud.score * 100)}%
                  </div>
                  <div className="queue-score-label">risk</div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Risk breakdown */}
        <div className="card">
          <div className="card-header">
            <h3>Risk Breakdown</h3>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{filtered.length} claims</span>
          </div>
          <div className="card-body" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{ width: 150, height: 150, flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={riskData} cx="50%" cy="50%" innerRadius={42} outerRadius={68} paddingAngle={3} dataKey="value">
                    {riskData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip formatter={(v) => v + ' claims'} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ flex: 1 }}>
              {riskData.map((r, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i < riskData.length - 1 ? '1px solid var(--border-light)' : 'none' }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: r.color, flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{r.name} Risk</div>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: r.color }}>{r.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Second row */}
      <div style={{ display: 'grid', gridTemplateColumns: '5fr 3fr', gap: 20 }}>

        {/* Trend chart */}
        <div className="card">
          <div className="card-header">
            <h3>Monthly Trend</h3>
            <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--text-muted)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: 1, background: '#1C1917' }} /> Claims</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: 1, background: '#E5484D' }} /> Flagged</span>
            </div>
          </div>
          <div className="card-body" style={{ paddingRight: 8 }}>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthlyTrends} barGap={2} barSize={14}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E0DED8" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} fontSize={11} />
                <YAxis axisLine={false} tickLine={false} fontSize={11} />
                <Tooltip contentStyle={{ borderRadius: 7, border: '1px solid #E0DED8', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', fontSize: 12, fontFamily: 'DM Sans' }} />
                <Bar dataKey="claims" fill="#1C1917" radius={[3, 3, 0, 0]} name="Claims" />
                <Bar dataKey="flagged" fill="#E5484D" radius={[3, 3, 0, 0]} name="Flagged" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Activity */}
        <div className="card">
          <div className="card-header">
            <h3>Activity</h3>
          </div>
          <div className="card-body" style={{ padding: '8px 20px' }}>
            {recentActivity.map((a, i) => (
              <div className="activity-item" key={i}>
                <div className={`activity-dot ${a.type}`} />
                <div>
                  <div className="activity-action">{a.action}</div>
                  <div className="activity-detail">{a.detail}</div>
                  <div className="activity-time">{a.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
