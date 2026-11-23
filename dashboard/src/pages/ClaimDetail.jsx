import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { claims } from '../data/mockData';

function FraudGauge({ score, risk }) {
  const pct = Math.round(score * 100);
  const color = risk === 'high' ? 'var(--coral)' : risk === 'medium' ? 'var(--amber)' : 'var(--green)';
  return (
    <div className="fraud-gauge">
      <div className="gauge-circle" style={{ borderColor: color }}>
        <div className="gauge-score" style={{ color }}>{pct}</div>
        <div className="gauge-label" style={{ color }}>{risk} risk</div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center' }}>
        AI Fraud Detection Score
      </div>
    </div>
  );
}

function SeverityBar({ severity }) {
  const levels = { low: 1, minor: 1, moderate: 2, high: 3, severe: 3 };
  const colors = { low: 'var(--green)', minor: 'var(--green)', moderate: 'var(--amber)', high: 'var(--coral)', severe: 'var(--coral)' };
  const level = levels[severity] || 1;
  return (
    <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
      {[1, 2, 3].map(i => (
        <div key={i} style={{
          width: 16, height: 5, borderRadius: 2,
          background: i <= level ? (colors[severity] || 'var(--border)') : 'var(--border)',
        }} />
      ))}
      <span style={{ fontSize: 11, marginLeft: 4, color: colors[severity] || 'var(--text-muted)', fontWeight: 600, textTransform: 'capitalize' }}>
        {severity}
      </span>
    </div>
  );
}

export default function ClaimDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const claim = claims.find(c => c.id === id);
  const [noteText, setNoteText] = useState('');
  const [localNotes, setLocalNotes] = useState([]);

  if (!claim) {
    return (
      <div className="page">
        <div className="back-btn" onClick={() => navigate('/claims')}>← Back</div>
        <p>Claim not found.</p>
      </div>
    );
  }

  const allNotes = [...claim.notes, ...localNotes];

  const addNote = () => {
    if (!noteText.trim()) return;
    setLocalNotes(prev => [...prev, {
      author: 'You',
      date: new Date().toISOString().split('T')[0],
      text: noteText.trim(),
    }]);
    setNoteText('');
  };

  return (
    <div className="page">
      <div className="back-btn" onClick={() => navigate('/claims')}>← Back to Claims</div>

      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2>{claim.id}</h2>
          <span className={`badge badge-${claim.status}`}>{claim.status}</span>
          <span className={`priority-dot priority-${claim.priority}`} />
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{claim.priority}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>&middot; {claim.policy.insurer}</span>
        </div>
        {(claim.status === 'pending' || claim.status === 'flagged') && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-success">Approve</button>
            <button className="btn btn-danger">Reject</button>
            <button className="btn btn-outline">Assign Surveyor</button>
          </div>
        )}
      </div>

      <div className="detail-grid">
        <div>
          {/* Customer & Vehicle */}
          <div className="card detail-section">
            <div className="card-header"><h3>Customer & Vehicle</h3></div>
            <div className="card-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Customer</div>
                  <div className="detail-row"><span className="detail-label">Name</span><span className="detail-value">{claim.customer.name}</span></div>
                  <div className="detail-row"><span className="detail-label">Phone</span><span className="detail-value">{claim.customer.phone}</span></div>
                  <div className="detail-row"><span className="detail-label">Member Since</span><span className="detail-value">{claim.customer.memberSince}</span></div>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Vehicle</div>
                  <div className="detail-row"><span className="detail-label">Vehicle</span><span className="detail-value">{claim.vehicle.year} {claim.vehicle.make} {claim.vehicle.model}</span></div>
                  <div className="detail-row"><span className="detail-label">Reg Number</span><span className="detail-value">{claim.vehicle.regNumber}</span></div>
                  <div className="detail-row"><span className="detail-label">Color</span><span className="detail-value">{claim.vehicle.color}</span></div>
                </div>
              </div>
            </div>
          </div>

          {/* Policy */}
          <div className="card detail-section">
            <div className="card-header"><h3>Policy</h3></div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Policy Number</span><span className="detail-value">{claim.policy.number}</span></div>
              <div className="detail-row"><span className="detail-label">Insurer</span><span className="detail-value">{claim.policy.insurer}</span></div>
              <div className="detail-row"><span className="detail-label">Type</span><span className="detail-value">{claim.policy.type}</span></div>
              <div className="detail-row"><span className="detail-label">Premium</span><span className="detail-value">Rs {claim.policy.premium.toLocaleString('en-IN')}</span></div>
              {claim.policy.idv > 0 && <div className="detail-row"><span className="detail-label">IDV</span><span className="detail-value">Rs {claim.policy.idv.toLocaleString('en-IN')}</span></div>}
              <div className="detail-row"><span className="detail-label">Expiry</span><span className="detail-value">{claim.policy.expiry}</span></div>
            </div>
          </div>

          {/* Accident */}
          <div className="card detail-section">
            <div className="card-header"><h3>Accident</h3></div>
            <div className="card-body">
              <div className="detail-row"><span className="detail-label">Date & Time</span><span className="detail-value">{claim.accident.date} at {claim.accident.time}</span></div>
              <div className="detail-row"><span className="detail-label">Location</span><span className="detail-value">{claim.accident.location}</span></div>
              <div className="detail-row"><span className="detail-label">Area</span><span className="detail-value">{claim.accident.area}</span></div>
              <div className="detail-row"><span className="detail-label">Fault</span><span className="detail-value">{claim.accident.fault}</span></div>
              <div className="detail-row">
                <span className="detail-label">Police Report</span>
                <span className="detail-value" style={{ color: claim.accident.policeReport ? 'var(--green)' : 'var(--coral)' }}>
                  {claim.accident.policeReport ? 'Filed' : 'Not Filed'}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Witnesses</span>
                <span className="detail-value" style={{ color: claim.accident.witnesses ? 'var(--green)' : 'var(--coral)' }}>
                  {claim.accident.witnesses ? 'Yes' : 'No'}
                </span>
              </div>
              <div style={{ marginTop: 14, padding: 14, background: 'var(--surface-alt)', borderRadius: 7, fontSize: 13, lineHeight: 1.6 }}>
                {claim.accident.description}
              </div>
            </div>
          </div>

          {/* Damage */}
          <div className="card detail-section">
            <div className="card-header">
              <h3>AI Damage Assessment</h3>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {Math.round(claim.damage.aiConfidence * 100)}% confidence &middot; {claim.damage.photos} photos
              </span>
            </div>
            <div className="card-body">
              <div style={{ display: 'flex', gap: 28, marginBottom: 20 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 4 }}>Severity</div>
                  <SeverityBar severity={claim.damage.severity} />
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 4 }}>Estimated Cost</div>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>Rs {claim.damage.estimatedCost.toLocaleString('en-IN')}</div>
                </div>
                {claim.policy.idv > 0 && (
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 4 }}>% of IDV</div>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{((claim.damage.estimatedCost / claim.policy.idv) * 100).toFixed(1)}%</div>
                  </div>
                )}
              </div>
              <table className="parts-table">
                <thead>
                  <tr><th>Part</th><th>Damage</th><th>Severity</th><th style={{ textAlign: 'right' }}>Cost</th></tr>
                </thead>
                <tbody>
                  {claim.damage.parts.map((p, i) => (
                    <tr key={i}>
                      <td style={{ fontWeight: 500 }}>{p.name}</td>
                      <td>{p.damage}</td>
                      <td><SeverityBar severity={p.severity} /></td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>Rs {p.cost.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--surface-alt)' }}>
                    <td colSpan={3} style={{ fontWeight: 700 }}>Total</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>Rs {claim.damage.estimatedCost.toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Documents */}
          <div className="card detail-section">
            <div className="card-header"><h3>Documents</h3></div>
            <div className="card-body">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {claim.documents.map((doc, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '8px 14px', background: 'var(--surface-alt)', borderRadius: 6,
                    fontSize: 12, fontWeight: 500, cursor: 'pointer',
                  }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                    </svg>
                    {doc}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div>
          {/* Fraud */}
          <div className="card detail-section">
            <div className="card-header"><h3>Fraud Analysis</h3></div>
            <FraudGauge score={claim.fraud.score} risk={claim.fraud.risk} />
            <div style={{ padding: '0 16px 16px' }}>
              {claim.fraud.factors.map((f, i) => (
                <div className="factor-row" key={i}>
                  <div className="factor-name">{f.name}</div>
                  <div className="factor-value">{f.value}</div>
                  <div className={`factor-impact impact-${f.impact}`}>{f.impact}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Timeline */}
          <div className="card detail-section">
            <div className="card-header"><h3>Timeline</h3></div>
            <div className="card-body">
              {claim.timeline.map((t, i) => (
                <div className="timeline-item" key={i}>
                  <div className="timeline-dot" style={{
                    background: t.event.includes('FLAGGED') ? 'var(--coral)' :
                                t.event.includes('approved') ? 'var(--green)' :
                                t.event.includes('rejected') ? 'var(--coral)' : 'var(--teal)',
                  }} />
                  <div>
                    <div style={{ fontWeight: 500 }}>{t.event}</div>
                    <div className="timeline-date">{t.date}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="card detail-section">
            <div className="card-header"><h3>Notes ({allNotes.length})</h3></div>
            <div className="card-body">
              {allNotes.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: 14 }}>No notes yet</div>
              )}
              {allNotes.map((n, i) => (
                <div className="note-item" key={i}>
                  <div className="note-meta">{n.author} &middot; {n.date}</div>
                  <div>{n.text}</div>
                </div>
              ))}
              <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addNote()}
                  placeholder="Add a note..."
                  style={{
                    flex: 1, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--border)',
                    fontSize: 13, outline: 'none', fontFamily: 'inherit',
                  }}
                />
                <button className="btn btn-teal" onClick={addNote}>Add</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
