import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInsurer, insurers, matchInsurer } from '../context/InsurerContext';
import { claims } from '../data/mockData';

const filters = ['all', 'pending', 'flagged', 'approved', 'rejected'];
const sortOptions = [
  { key: 'priority', label: 'Priority' },
  { key: 'fraud', label: 'Fraud Score' },
  { key: 'date', label: 'Date Filed' },
  { key: 'cost', label: 'Damage Cost' },
];

const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };

export default function Claims() {
  const navigate = useNavigate();
  const { selected } = useInsurer();
  const currentInsurer = insurers.find(i => i.id === selected);

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('priority');

  const insurerFiltered = useMemo(() => claims.filter(c => matchInsurer(c, selected)), [selected]);

  const filtered = useMemo(() => {
    let result = filter === 'all' ? [...insurerFiltered] : insurerFiltered.filter(c => c.status === filter);

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(c =>
        c.id.toLowerCase().includes(q) ||
        c.customer.name.toLowerCase().includes(q) ||
        c.vehicle.make.toLowerCase().includes(q) ||
        c.vehicle.model.toLowerCase().includes(q) ||
        c.vehicle.regNumber.toLowerCase().includes(q) ||
        c.policy.insurer.toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      if (sortBy === 'priority') return (priorityOrder[a.priority] ?? 4) - (priorityOrder[b.priority] ?? 4);
      if (sortBy === 'fraud') return b.fraud.score - a.fraud.score;
      if (sortBy === 'date') return b.filedDate.localeCompare(a.filedDate);
      if (sortBy === 'cost') return b.damage.estimatedCost - a.damage.estimatedCost;
      return 0;
    });

    return result;
  }, [filter, search, sortBy, insurerFiltered]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2>Claims{selected !== 'all' ? ` — ${currentInsurer.name}` : ''}</h2>
          <p>{insurerFiltered.length} claims &middot; {insurerFiltered.filter(c => c.status === 'pending' || c.status === 'flagged').length} need attention</p>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="search-bar" style={{ flex: '1 1 260px', maxWidth: 360 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="text"
            placeholder="Search claims..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-bar">
          {filters.map(f => {
            const count = f === 'all' ? insurerFiltered.length : insurerFiltered.filter(c => c.status === f).length;
            return (
              <button
                key={f}
                className={`filter-btn ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)} ({count})
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginLeft: 'auto' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sort:</span>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            style={{
              padding: '5px 8px', borderRadius: 5, border: '1px solid var(--border)',
              fontSize: 12, fontFamily: 'inherit', color: 'var(--text)', background: 'var(--surface)',
              cursor: 'pointer',
            }}
          >
            {sortOptions.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <table className="claims-table">
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>Claim ID</th>
              <th>Customer</th>
              <th>Vehicle</th>
              {selected === 'all' && <th>Insurer</th>}
              <th>Filed</th>
              <th>Damage</th>
              <th>Fraud</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id} onClick={() => navigate(`/claims/${c.id}`)}>
                <td><span className={`priority-dot priority-${c.priority}`} title={c.priority} /></td>
                <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{c.id}</td>
                <td>
                  <div style={{ fontWeight: 500 }}>{c.customer.name}</div>
                </td>
                <td>
                  <div>{c.vehicle.make} {c.vehicle.model}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.vehicle.regNumber}</div>
                </td>
                {selected === 'all' && (
                  <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{c.policy.insurer}</td>
                )}
                <td style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{c.filedDate}</td>
                <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: 12 }}>
                  Rs {c.damage.estimatedCost.toLocaleString('en-IN')}
                </td>
                <td>
                  <span style={{
                    fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                    color: c.fraud.risk === 'high' ? 'var(--coral)' : c.fraud.risk === 'medium' ? 'var(--amber)' : 'var(--green)',
                  }}>
                    {Math.round(c.fraud.score * 100)}%
                  </span>
                </td>
                <td><span className={`badge badge-${c.status}`}>{c.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="empty-state">
            <p>No claims match your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
