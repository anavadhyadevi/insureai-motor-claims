import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api';
import ClaimFiles from '../components/ClaimFiles';

const REQUIRED_DOCUMENTS = ['claim_form', 'fir', 'rc', 'repair_estimate', 'photo'];
const DOCUMENT_LABELS = {
  claim_form: 'Claim form', fir: 'FIR', rc: 'Registration certificate',
  repair_estimate: 'Repair estimate', invoice: 'Invoice', photo: 'Damage photo',
};

function display(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

function formatDocument(type) {
  return DOCUMENT_LABELS[type] || type.replaceAll('_', ' ');
}

function DetailCard({ title, children }) {
  return <section className="card detail-section"><div className="card-header"><h3>{title}</h3></div><div className="card-body">{children}</div></section>;
}

export default function ClaimDetail({ token }) {
  const { id } = useParams();
  const [claim, setClaim] = useState(null);
  const [explanation, setExplanation] = useState(null);
  const [review, setReview] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');

  const loadClaim = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimResult, explanationResult, timelineResult, reviewResult] = await Promise.allSettled([
        apiRequest(`/api/claims/${id}`, token),
        apiRequest(`/api/claims/${id}/explanation`, token),
        apiRequest(`/api/claims/${id}/timeline`, token),
        apiRequest(`/api/review/${id}/decision`, token),
      ]);
      if (claimResult.status === 'rejected') throw claimResult.reason;
      if (explanationResult.status === 'rejected') throw explanationResult.reason;
      if (timelineResult.status === 'rejected') throw timelineResult.reason;
      setClaim(claimResult.value);
      setExplanation(explanationResult.value);
      setTimeline(timelineResult.value);
      setReview(reviewResult.status === 'fulfilled' ? reviewResult.value : null);
      if (reviewResult.status === 'rejected' && !(reviewResult.reason instanceof ApiError && reviewResult.reason.status === 404)) {
        setError(reviewResult.reason.message || 'Unable to load the reviewer recommendation.');
      }
    } catch (requestError) {
      setError(requestError.message || 'Unable to load this claim.');
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => { loadClaim(); }, [loadClaim]);

  async function decide(decision) {
    const route = review?.route || explanation?.recommendation?.route;
    const recommendedDecision = route === 'proceed' ? 'approve' : route === 'request_documents' ? 'request_documents' : null;
    const requiresReason = decision === 'reject' || (recommendedDecision && decision !== recommendedDecision);
    if (requiresReason && !reason.trim()) {
      setError(decision === 'reject'
        ? 'Enter a written reason before rejecting this claim.'
        : 'Enter a reason before choosing a decision that overrides the AI recommendation.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = { decision, ...(reason.trim() ? { reason: reason.trim() } : {}) };
      const result = await apiRequest(`/api/review/${id}/decision`, token, {
        method: 'POST', body: JSON.stringify(payload),
      });
      setNotice(`Decision recorded. Claim status: ${result.status}.`);
      setReason('');
      await loadClaim();
    } catch (requestError) {
      setError(requestError.message || 'Unable to record this decision.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page"><Link className="back-btn" to="/claims">← Back to Queue</Link><div className="card loading-state">Loading claim…</div></div>;
  if (!claim) return <div className="page"><Link className="back-btn" to="/claims">← Back to Queue</Link><div className="alert alert-error">{error || 'Claim not found.'}</div></div>;

  const documentInventory = explanation?.documents || { received: [], missing: REQUIRED_DOCUMENTS };
  const documentFiles = explanation?.document_files || [];
  const recommendation = review || explanation?.recommendation;
  const score = review?.score_percent ?? (review?.fraud_score == null ? null : review.fraud_score * 100);
  const isFinalDecision = claim.status === 'Approved' || claim.status === 'Rejected';

  return (
    <div className="page">
      <Link className="back-btn" to="/claims">← Back to Review Queue</Link>
      <div className="page-header claim-detail-header">
        <div className="claim-title-group"><div className="claim-title-row"><h2>Claim #{claim.claim_id}</h2><span className={`status-pill ${claim.status === 'Approved' ? 'status-approved' : claim.status === 'Rejected' ? 'status-rejected' : ''}`}>{claim.status}</span></div><p>Incident {display(claim.incident_date)}</p></div>
        <button type="button" className="btn btn-outline" onClick={loadClaim} disabled={loading}>Refresh</button>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      <div className="review-grid">
        <div className="review-column">
          <DetailCard title="Claim details">
            <div className="detail-row"><span className="detail-label">Vehicle</span><span className="detail-value">{claim.vehicle_number || '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Claimed amount</span><span className="detail-value">₹{Number(claim.claimed_amount || 0).toLocaleString('en-IN')}</span></div>
            <div className="detail-row"><span className="detail-label">Incident date</span><span className="detail-value">{display(claim.incident_date)}</span></div>
            <div className="claim-description">{claim.incident_description || 'No incident description provided.'}</div>
          </DetailCard>

          <DetailCard title="Damage findings">
            {explanation.findings?.length ? <div className="finding-list">{explanation.findings.map(finding => (
              <article className="finding-row" key={finding.finding_id}>
                <div><strong>{finding.part || 'Vehicle part'}</strong><span>{finding.damage_type || 'Damage'} · {finding.severity || 'Severity not provided'}</span></div>
                <span className={`finding-label ${finding.damage_status === 'confirmed' ? 'finding-confirmed' : finding.damage_status === 'possible' ? 'finding-possible' : 'finding-unknown'}`}>
                  {finding.damage_status === 'confirmed' ? 'Confirmed' : finding.damage_status === 'possible' ? 'Possible' : 'Needs review'}
                </span>
              </article>
            ))}</div> : <p className="text-muted">No damage findings are available.</p>}
          </DetailCard>

          <DetailCard title="Documents">
            <div className="document-columns">
              <div><h4>Received</h4>{documentInventory.received?.length ? documentInventory.received.map(doc => <div className="document-item received" key={doc}>✓ {formatDocument(doc)}</div>) : <p className="text-muted">None received</p>}</div>
              <div><h4>Missing</h4>{documentInventory.missing?.length ? documentInventory.missing.map(doc => <div className="document-item missing" key={doc}>• {formatDocument(doc)}</div>) : <p className="text-muted">None</p>}</div>
            </div>
          </DetailCard>

          <DetailCard title="Documents and photos">
            <ClaimFiles claimId={claim.claim_id} documents={documentFiles} token={token} />
          </DetailCard>

          <DetailCard title="OCR extracted fields">
            {documentFiles.some(doc => doc.extracted_fields && Object.keys(doc.extracted_fields).length > 0) ? (
              documentFiles.filter(doc => doc.extracted_fields && Object.keys(doc.extracted_fields).length > 0).map(doc => (
                <div key={doc.document_id} className="ocr-doc-group">
                  <h4 className="ocr-doc-title">{DOCUMENT_LABELS[doc.doc_type] || doc.doc_type}</h4>
                  {Object.entries(doc.extracted_fields).map(([field, val]) => {
                    const value = typeof val === 'object' && val !== null ? val.value : val;
                    const confidence = typeof val === 'object' && val !== null ? val.confidence : null;
                    return (
                      <div className="detail-row" key={field}>
                        <span className="detail-label">{field.replaceAll('_', ' ')}</span>
                        <span className="detail-value">
                          {value || '—'}
                          {confidence != null && <span className={`ocr-confidence ${confidence >= 0.8 ? 'ocr-high' : confidence >= 0.5 ? 'ocr-medium' : 'ocr-low'}`}>{Math.round(confidence * 100)}%</span>}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            ) : <p className="text-muted">No fields have been extracted from uploaded documents yet.</p>}
          </DetailCard>

          <DetailCard title="Claim timeline">
            {timeline.length ? <div className="review-timeline">{timeline.map((event, index) => (
              <div className="review-timeline-item" key={`${event.logged_at}-${index}`}>
                <span className="timeline-dot" />
                <div><strong>{event.action.replaceAll('_', ' ')}</strong><span>{event.actor_type}{event.actor ? ` · ${event.actor}` : ''} · {display(event.logged_at)}</span>
                  {event.details && Object.keys(event.details).length > 0 && <pre>{JSON.stringify(event.details, null, 2)}</pre>}
                </div>
              </div>
            ))}</div> : <p className="text-muted">No timeline events are available.</p>}
          </DetailCard>
        </div>

        <div className="review-column">
          {isFinalDecision && <DetailCard title="Decision">
            <div className="decision-outcome"><span className={`status-pill ${claim.status === 'Approved' ? 'status-approved' : 'status-rejected'}`}>{explanation?.decision?.outcome || claim.status}</span></div>
            <div className="detail-row"><span className="detail-label">Decided by</span><span className="detail-value">{explanation?.decision?.decided_by || 'Claims processing'}</span></div>
            <div className="detail-row"><span className="detail-label">Date and time</span><span className="detail-value">{display(explanation?.decision?.decided_at || claim.updated_at)}</span></div>
            <div className="decision-reason">{explanation?.decision?.reason?.trim() || 'No written reason provided'}</div>
          </DetailCard>}
          <DetailCard title="AI recommendation">
            {recommendation ? <>
              <div className="recommendation-route">{recommendation.route.replaceAll('_', ' ')}</div>
              <p className="recommendation-reasoning">{recommendation.reasoning || 'No reasoning was provided.'}</p>
              {recommendation.evidence?.length > 0 && <ul className="evidence-list">{recommendation.evidence.map((item, index) => <li key={index}>{item.reason || JSON.stringify(item)}</li>)}</ul>}
            </> : <p className="text-muted">No AI recommendation is available. A decision cannot be submitted until a recommendation exists.</p>}
          </DetailCard>

          <DetailCard title="Fraud assessment">
            {review ? <>
              <div className="fraud-score">{score == null ? 'Unavailable' : `${Math.round(score)}%`}</div>
              <div className="fraud-risk">{review.risk_level || 'Risk level unavailable'}</div>
              {review.fraud_status === 'not run' && <p className="text-muted">The fraud assessment did not run.</p>}
            </> : <p className="text-muted">No reviewer fraud assessment is available for this claim.</p>}
          </DetailCard>

          <DetailCard title="Explainability (XAI)">
            {explanation?.counterfactuals?.length > 0 ? (
              <div className="xai-section">
                <p className="xai-subtitle">What would change the outcome?</p>
                {explanation.counterfactuals.map((cf, i) => (
                  <div className="xai-item" key={i}>
                    <span className="xai-factor">{cf.factor?.replaceAll('_', ' ') || `Factor ${i + 1}`}</span>
                    <span className="xai-change">{cf.original} → {cf.changed}</span>
                    <span className={`xai-impact ${cf.flips_decision ? 'xai-flips' : ''}`}>{cf.flips_decision ? 'Would flip decision' : 'No impact on decision'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="xai-section">
                {recommendation?.evidence?.length > 0 ? <>
                  <p className="xai-subtitle">Key factors in this decision</p>
                  <ul className="evidence-list">{recommendation.evidence.map((item, i) => <li key={i}>{item.reason || JSON.stringify(item)}</li>)}</ul>
                </> : <p className="text-muted">Counterfactual explanations will appear here once the XAI module is connected.</p>}
              </div>
            )}
          </DetailCard>

          {recommendation && !isFinalDecision && <DetailCard title="Investigator decision">
            <label className="reason-label">Reason {reason.trim() ? '(provided)' : '(required for rejection; required when overriding the recommendation)'}
              <textarea rows="4" value={reason} onChange={event => setReason(event.target.value)} placeholder="Write the reason for your decision…" />
            </label>
            <div className="decision-actions">
              <button className="btn btn-success" disabled={busy} onClick={() => decide('approve')}>Approve</button>
              <button className="btn btn-danger" disabled={busy} onClick={() => decide('reject')}>Reject</button>
              <button className="btn btn-outline" disabled={busy} onClick={() => decide('request_documents')}>Request documents</button>
            </div>
            {busy && <p className="text-muted">Recording decision…</p>}
          </DetailCard>}
        </div>
      </div>
    </div>
  );
}
