import React, { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { useInsurer, insurers, matchInsurer } from '../context/InsurerContext';
import {
  claims, stats, monthlyTrends, topFraudIndicators,
  claimsByInsurer, processingTimeByStatus,
} from '../data/mockData';

const fmt = (n) => n.toLocaleString('en-IN');

export default function Analytics() {
  const { selected } = useInsurer();
  const currentInsurer = insurers.find(i => i.id === selected);
  const filtered = useMemo(() => claims.filter(c => matchInsurer(c, selected)), [selected]);

  const approved = filtered.filter(c => c.status === 'approved').length;
  const rejected = filtered.filter(c => c.status === 'rejected').length;
  const flagged = filtered.filter(c => c.fraud.risk === 'high' || c.status === 'flagged').length;
  const total = filtered.length;
  const approvalRate = total > 0 ? Math.round(approved / total * 100) : 0;
  const totalCost = filtered.reduce((s, c) => s + c.damage.estimatedCost, 0);
  const avgCost = total > 0 ? Math.round(totalCost / total) : 0;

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

  const statusData = useMemo(() => [
    { name: 'Pending', value: filtered.filter(c => c.status === 'pending').length, color: '#2563EB' },
    { name: 'Flagged', value: filtered.filter(c => c.status === 'flagged').length, color: '#D97706' },
    { name: 'Approved', value: approved, color: '#16A34A' },
    { name: 'Rejected', value: rejected, color: '#E5484D' },
  ].filter(d => d.value > 0), [filtered, approved, rejected]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2>Analytics{selected !== 'all' ? ` — ${currentInsurer.name}` : ''}</h2>
          <p>Fraud patterns, claim trends, and model performance</p>
        </div>
      </div>

      {/* Top metrics */}
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Approval Rate</div>
          <div className="kpi-value" style={{ color: 'var(--green)' }}>{approvalRate}%</div>
          <div className="kpi-sub">{approved} of {total} claims</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Flagged Claims</div>
          <div className="kpi-value" style={{ color: 'var(--coral)' }}>{flagged}</div>
          <div className="kpi-sub">{total > 0 ? Math.round(flagged / total * 100) : 0}% of total</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Avg Claim Value</div>
          <div className="kpi-value" style={{ fontSize: 20 }}>Rs {fmt(avgCost)}</div>
          <div className="kpi-sub">Across {total} claims</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Exposure</div>
          <div className="kpi-value" style={{ fontSize: 20 }}>Rs {fmt(totalCost)}</div>
          <div className="kpi-sub">Estimated damage</div>
        </div>
      </div>

      {/* Row 1 */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 20, marginBottom: 20 }}>

        {/* Trend */}
        <div className="card">
          <div className="card-header"><h3>Monthly Claims Volume</h3></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={monthlyTrends}>
                <defs>
                  <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1C1917" stopOpacity={0.08} />
                    <stop offset="95%" stopColor="#1C1917" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E0DED8" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} fontSize={11} />
                <YAxis axisLine={false} tickLine={false} fontSize={11} />
                <Tooltip contentStyle={{ borderRadius: 7, border: '1px solid #E0DED8', fontSize: 12, fontFamily: 'DM Sans' }} />
                <Area type="monotone" dataKey="claims" stroke="#1C1917" strokeWidth={2} fill="url(#gArea)" name="Total" />
                <Line type="monotone" dataKey="flagged" stroke="#E5484D" strokeWidth={2} dot={false} name="Flagged" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status split */}
        <div className="card">
          <div className="card-header"><h3>Claims by Status</h3></div>
          <div className="card-body" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 140, height: 140, flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="50%" innerRadius={38} outerRadius={62} paddingAngle={3} dataKey="value">
                    {statusData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ flex: 1 }}>
              {statusData.map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0' }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} />
                  <span style={{ flex: 1, fontSize: 13 }}>{s.name}</span>
                  <span style={{ fontWeight: 700, fontSize: 14, color: s.color }}>{s.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>

        {/* Fraud indicators */}
        <div className="card">
          <div className="card-header">
            <h3>Top Fraud Indicators</h3>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Among flagged claims</span>
          </div>
          <div className="card-body" style={{ padding: '10px 20px 16px' }}>
            {topFraudIndicators.map((ind, i) => (
              <div className="indicator-bar" key={i}>
                <div className="indicator-name">{ind.indicator}</div>
                <div className="indicator-track">
                  <div className="indicator-fill" style={{
                    width: `${ind.pct}%`,
                    background: ind.pct > 35 ? 'var(--coral)' : ind.pct > 25 ? 'var(--amber)' : 'var(--teal)',
                  }} />
                </div>
                <div className="indicator-pct" style={{ color: ind.pct > 35 ? 'var(--coral)' : ind.pct > 25 ? 'var(--amber)' : 'var(--teal)' }}>
                  {ind.pct}%
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Claims by insurer */}
        {selected === 'all' ? (
          <div className="card">
            <div className="card-header"><h3>Claims by Insurer</h3></div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={claimsByInsurer} layout="vertical" barSize={14}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E0DED8" />
                  <XAxis type="number" axisLine={false} tickLine={false} fontSize={11} />
                  <YAxis type="category" dataKey="insurer" axisLine={false} tickLine={false} fontSize={11} width={90} />
                  <Tooltip contentStyle={{ borderRadius: 7, border: '1px solid #E0DED8', fontSize: 12, fontFamily: 'DM Sans' }} />
                  <Bar dataKey="claims" fill="#1C1917" radius={[0, 3, 3, 0]} name="Total" />
                  <Bar dataKey="flagged" fill="#E5484D" radius={[0, 3, 3, 0]} name="Flagged" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="card">
            <div className="card-header"><h3>Processing Time</h3></div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={processingTimeByStatus} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E0DED8" />
                  <XAxis dataKey="status" axisLine={false} tickLine={false} fontSize={10} />
                  <YAxis axisLine={false} tickLine={false} fontSize={11} unit=" d" />
                  <Tooltip contentStyle={{ borderRadius: 7, border: '1px solid #E0DED8', fontSize: 12, fontFamily: 'DM Sans' }} />
                  <Bar dataKey="days" fill="#0D9488" radius={[4, 4, 0, 0]} name="Avg Days" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Model performance */}
      <div className="card">
        <div className="card-header"><h3>AI Model Performance</h3></div>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
            {[
              { label: 'Detection Accuracy', value: '94.2%', color: 'var(--green)' },
              { label: 'Precision', value: '89.7%', color: 'var(--teal)' },
              { label: 'Recall', value: '91.3%', color: 'var(--blue)' },
              { label: 'F1 Score', value: '90.5%', color: 'var(--teal)' },
              { label: 'Damage Est.', value: '87.6%', color: 'var(--green)' },
              { label: 'RAG Quality', value: '92.1%', color: 'var(--blue)' },
            ].map((m, i) => (
              <div key={i} style={{ padding: '14px', background: 'var(--surface-alt)', borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 800, color: m.color, letterSpacing: -0.5 }}>{m.value}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
