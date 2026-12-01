import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';

const STATUS_FILTERS = ['All', 'Under review', 'Approved', 'Rejected', 'Documents requested', 'Submitted'];
const RISK_FILTERS = ['All Risk', 'High', 'Medium', 'Low'];
const PAGE_SIZE = 10;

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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState('All Risk');
  const [page, setPage] = useState(1);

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

  const filtered = useMemo(() => {
    let result = claims;
    if (statusFilter !== 'All') result = result.filter(c => c.status === statusFilter);
    if (riskFilter !== 'All Risk') result = result.filter(c => c.risk_level === riskFilter);
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter(c =>
        String(c.claim_id).includes(q) ||
        (c.vehicle_number || '').toLowerCase().includes(q) ||
        (c.status || '').toLowerCase().includes(q) ||
        (c.risk_level || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [claims, statusFilter, riskFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, statusFilter, riskFilter]);

  return (
    <div className="page">
      <div className="page-header">
        <div><h2>Review Queue</h2><p>Claims awaiting investigator review, with priority claims first.</p></div>
        <button type="button" className="btn btn-outline" onClick={loadQueue} disabled={loading}>Refresh</button>
      </div>

      {!loading && claims.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
          <div className="search-bar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" placeholder="Search by claim ID, vehicle number, status…" value={search} onChange={e => setSearch(e.target.value)} />
            {search && <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 16, padding: 0, lineHeight: 1 }} onClick={() => setSearch('')}>✕</button>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="filter-bar">
              {STATUS_FILTERS.map(s => (
                <button key={s} type="button" className={`filter-btn${statusFilter === s ? ' active' : ''}`} onClick={() => setStatusFilter(s)}>{s}</button>
              ))}
            </div>
            <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 4px' }} />
            <div className="filter-bar">
              {RISK_FILTERS.map(r => (
                <button key={r} type="button" className={`filter-btn${riskFilter === r ? ' active' : ''}`} onClick={() => setRiskFilter(r)}>{r}</button>
              ))}
            </div>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>{filtered.length} claim{filtered.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      )}

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {loading ? <div className="card loading-state">Loading review queue…</div> : (
        <div className="card">
          <table className="claims-table">
            <thead><tr><th>Priority</th><th>Claim</th><th>Vehicle</th><th>Incident</th><th>Claimed Amount</th><th>Fraud Risk</th><th>Status</th></tr></thead>
            <tbody>
              {paged.map(claim => (
                <tr key={claim.claim_id} onClick={() => navigate(`/claims/${claim.claim_id}`)} tabIndex="0"
                  onKeyDown={event => event.key === 'Enter' && navigate(`/claims/${claim.claim_id}`)}>
                  <td>{claim.priority ? <span className="priority-badge priority-high">Priority</span> : <span className="text-muted">Standard</span>}</td>
                  <td className="claim-id">#{claim.claim_id}</td>
                  <td>{claim.vehicle_number || '—'}</td>
                  <td>{formatDate(claim.incident_date)}</td>
                  <td>{formatAmount(claim.claimed_amount)}{parseCents(claim.claimed_amount) !== null && parseCents(claim.sum_insured) !== null && parseCents(claim.claimed_amount) > parseCents(claim.sum_insured) && <small className="text-muted">Exceeds sum insured</small>}</td>
                  <td>{claim.risk_level || (claim.fraud_status === 'not run' ? 'Unavailable' : 'Not checked')}</td>
                  <td><span className={`status-pill${claim.status === 'Approved' ? ' status-approved' : claim.status === 'Rejected' ? ' status-rejected' : ''}`}>{claim.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!paged.length && !error && <div className="empty-state"><p>{filtered.length === 0 && claims.length > 0 ? 'No claims match your filters.' : 'No claims are waiting for review.'}</p></div>}

          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px 20px', borderTop: '1px solid var(--border-light)' }}>
              <button type="button" className="btn btn-outline" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} style={{ padding: '5px 10px', fontSize: 12 }}>← Prev</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} type="button" className={`filter-btn${p === safePage ? ' active' : ''}`} onClick={() => setPage(p)} style={{ minWidth: 32 }}>{p}</button>
              ))}
              <button type="button" className="btn btn-outline" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} style={{ padding: '5px 10px', fontSize: 12 }}>Next →</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
