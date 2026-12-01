import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';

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

export default function Claims({ token }) {
  const navigate = useNavigate();
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await apiRequest('/api/review/queue', token);
      rows.sort((a, b) => Number(b.priority) - Number(a.priority) || a.claim_id - b.claim_id);
      setClaims(rows);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load the review queue.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  return (
    <div className="page">
      <div className="page-header">
        <div><h2>Review Queue</h2><p>Claims awaiting investigator review, with priority claims first.</p></div>
        <button type="button" className="btn btn-outline" onClick={loadQueue} disabled={loading}>Refresh</button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {loading ? <div className="card loading-state">Loading review queue…</div> : (
        <div className="card">
          <table className="claims-table">
            <thead><tr><th>Priority</th><th>Claim</th><th>Vehicle</th><th>Incident</th><th>Claimed Amount</th><th>Fraud Risk</th><th>Status</th></tr></thead>
            <tbody>
              {claims.map(claim => (
                <tr key={claim.claim_id} onClick={() => navigate(`/claims/${claim.claim_id}`)} tabIndex="0"
                  onKeyDown={event => event.key === 'Enter' && navigate(`/claims/${claim.claim_id}`)}>
                  <td>{claim.priority ? <span className="priority-badge priority-high">Priority</span> : <span className="text-muted">Standard</span>}</td>
                  <td className="claim-id">#{claim.claim_id}</td>
                  <td>{claim.vehicle_number || '—'}</td>
                  <td>{formatDate(claim.incident_date)}</td>
                  <td>{formatAmount(claim.claimed_amount)}{parseCents(claim.claimed_amount) !== null && parseCents(claim.sum_insured) !== null && parseCents(claim.claimed_amount) > parseCents(claim.sum_insured) && <small className="text-muted">Exceeds sum insured</small>}</td>
                  <td>{claim.risk_level || (claim.fraud_status === 'not run' ? 'Unavailable' : 'Not checked')}</td>
                  <td><span className="status-pill">{claim.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!claims.length && !error && <div className="empty-state"><p>No claims are waiting for review.</p></div>}
        </div>
      )}
    </div>
  );
}
