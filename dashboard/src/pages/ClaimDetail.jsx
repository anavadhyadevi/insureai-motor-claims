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

function formatAmount(value) {
  const cents = parseCents(value);
  return cents !== null && cents > 0n ? formatCents(cents) : 'Not provided';
}

function parseCents(value) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const cents = BigInt(match[2]) * 100n + BigInt((match[3] || '').padEnd(2, '0'));
  return match[1] ? -cents : cents;
}

function formatCents(cents) {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const rupees = (absolute / 100n).toString();
  const lastThree = rupees.slice(-3);
  const leading = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${negative ? '-' : ''}${leading ? `${leading},` : ''}${lastThree}.${(absolute % 100n).toString().padStart(2, '0')}`;
}

function extractedAmount(document) {
  const extracted = document?.extracted_fields || {};
  const fields = extracted.fields || extracted;
  for (const name of ['amount', 'invoice_amount', 'estimate_amount', 'total_amount', 'total', 'repair_cost', 'total_cost']) {
    let value = fields[name];
    if (value && typeof value === 'object') value = value.amount ?? value.value;
    if (value == null || typeof value === 'boolean') continue;
    const normalized = String(value).replace(/[₹,\s]/g, '');
    if (parseCents(normalized) !== null && parseCents(normalized) > 0n) return normalized;
  }
  return '';
}

function availableAmountSources(documents = []) {
  return documents.filter(document => ['invoice', 'repair_estimate'].includes(document.doc_type));
}

function calculatePreview(source, deductible, sumInsured, adjustment, expectedAmount = null) {
  if ([sumInsured, adjustment].some(value => value === null)
    || (expectedAmount === null && [source, deductible].some(value => value === null))) return null;
  const afterDeductible = expectedAmount !== null
    ? expectedAmount
    : source > deductible ? source - deductible : 0n;
  const capped = afterDeductible < sumInsured ? afterDeductible : sumInsured;
  const adjusted = capped + adjustment;
  return {
    afterDeductible,
    capped,
    approved: adjusted < 0n ? 0n : adjusted > sumInsured ? sumInsured : adjusted,
  };
}
function formatDocument(type) {
  return DOCUMENT_LABELS[type] || type.replaceAll('_', ' ');
}

function groupFindingsByPhoto(findings = [], documents = []) {
  const grouped = new Map();
  findings.forEach(finding => {
    const key = finding.document_id == null ? 'unknown' : String(finding.document_id);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(finding);
  });
  return Array.from(grouped, ([documentId, photoFindings]) => ({
    document: documentId === 'unknown' ? null : documents.find(document =>
      document.doc_type === 'photo' && String(document.document_id) === documentId),
    documentId,
    findings: photoFindings,
  }));
}

function breakdownAmount(value) {
  const cents = parseCents(value);
  return cents === null ? '—' : formatCents(cents);
}

function ApprovalBreakdown({ breakdown, approvedAmount }) {
  if (!breakdown) return <p className="text-muted">Breakdown unavailable for this decision</p>;
  const sourceLabel = formatDocument(breakdown.source_document_type || 'repair_estimate');
  if (breakdown.expected_amount !== null && breakdown.expected_amount !== undefined) return <div className="approval-breakdown">
    <h4>Approved amount breakdown</h4>
    <div className="detail-row"><span className="detail-label">Expected amount after depreciation and deductibles</span><span className="detail-value">{breakdownAmount(breakdown.expected_amount)}</span></div>
    <div className="detail-row"><span className="detail-label">After sum insured cap</span><span className="detail-value">{breakdownAmount(breakdown.capped_amount)} (limit {breakdownAmount(breakdown.sum_insured)})</span></div>
    <div className="detail-row"><span className="detail-label">Investigator adjustment{breakdown.adjustment_reason ? `: ${breakdown.adjustment_reason}` : ''}</span><span className="detail-value">{breakdownAmount(breakdown.adjustment_amount)}</span></div>
    <div className="detail-row approval-total"><strong>Approved amount</strong><strong>{breakdownAmount(approvedAmount || breakdown.approved_amount)}</strong></div>
    <p className="text-muted">Reviewed source: {sourceLabel} {breakdownAmount(breakdown.source_amount)}</p>
  </div>;
  return <div className="approval-breakdown">
    <h4>Approved amount breakdown</h4>
    <p className="text-muted">{breakdown.depreciation_note || 'No depreciation applied: save an expected amount snapshot first'}</p>
    <div className="detail-row"><span className="detail-label">{sourceLabel}</span><span className="detail-value">{breakdownAmount(breakdown.source_amount)}</span></div>
    <div className="detail-row"><span className="detail-label">Policy deductible</span><span className="detail-value">− {breakdownAmount(breakdown.deductible)}</span></div>
    <div className="detail-row"><span className="detail-label">After deductible</span><span className="detail-value">{breakdownAmount(breakdown.amount_after_deductible)}</span></div>
    <div className="detail-row"><span className="detail-label">Sum insured cap</span><span className="detail-value">{breakdownAmount(breakdown.capped_amount)} (limit {breakdownAmount(breakdown.sum_insured)})</span></div>
    <div className="detail-row"><span className="detail-label">Investigator adjustment</span><span className="detail-value">{breakdownAmount(breakdown.adjustment_amount)}</span></div>
    {breakdown.adjustment_reason && <p className="text-muted">Adjustment reason: {breakdown.adjustment_reason}</p>}
    <div className="detail-row approval-total"><strong>Approved amount</strong><strong>{breakdownAmount(approvedAmount || breakdown.approved_amount)}</strong></div>
  </div>;
}

function ExpectedBreakdown({ breakdown, amount, comparisons = {} }) {
  if (!breakdown) return <p className="text-muted">Expected amount unavailable until an investigator saves a calculation.</p>;
  if (!breakdown.available) return <p className="text-muted">Expected amount unavailable: {breakdown.reason}</p>;
  return <div className="approval-breakdown">
    <h4>Expected amount breakdown</h4>
    {breakdown.used_default_schedule && <p className="text-muted">Using default IRDAI tariff schedule</p>}
    {breakdown.schedule_key === 'irda-motor-tariff' && <p className="text-muted">Rates follow the IRDAI motor tariff schedule but are not yet verified against this policy's wording.</p>}
    {breakdown.illustrative && <p className="text-muted">Illustrative only—depreciation rates are unverified.</p>}
    {breakdown.lines.filter(line => parseCents(line.amount) > 0n).map(line => <div key={line.category} className="detail-row"><span className="detail-label">{line.sentence}{!line.verified ? ' (Pending verification)' : ''}</span><span className="detail-value">{breakdownAmount(line.net_amount)}</span></div>)}
    <div className="detail-row"><span className="detail-label">Labour (no depreciation)</span><span className="detail-value">{formatAmount(breakdown.labour)}</span></div>
    <div className="detail-row approval-total"><strong>Expected amount</strong><strong>{formatAmount(amount || breakdown.expected_amount)}</strong></div>
    {comparisons.claimed && <p>{comparisons.claimed}</p>}{comparisons.approved && <p>{comparisons.approved}</p>}
  </div>;
}

function DetailCard({ title, children }) {
  return <section className="card detail-section"><div className="card-header"><h3>{title}</h3></div><div className="card-body">{children}</div></section>;
}

export default function ClaimDetail({ token }) {
  const { id } = useParams();
  const [claim, setClaim] = useState(null);
  const [policy, setPolicy] = useState(null);
  const [explanation, setExplanation] = useState(null);
  const [review, setReview] = useState(null);
  const [fraudModelExplanation, setFraudModelExplanation] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');
  const [sourceDocumentId, setSourceDocumentId] = useState('');
  const [sourceAmount, setSourceAmount] = useState('');
  const [adjustmentAmount, setAdjustmentAmount] = useState('0.00');
  const [approvedAmount, setApprovedAmount] = useState('');
  const [partAmounts, setPartAmounts] = useState({ metal_amount: '', rubber_plastic_amount: '', glass_amount: '', fibreglass_amount: '0.00', labour_amount: '' });
  const providedFraudInputCount = fraudModelExplanation?.main_view?.provided_input_count;
  const sharedFraudCaption = Number.isInteger(providedFraudInputCount)
    ? `Proxy model trained on US data, using about ${providedFraudInputCount} of 29 inputs. Information only; it does not decide the claim.`
    : fraudModelExplanation?.caption;

  const loadClaim = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimResult, explanationResult, timelineResult, reviewResult, modelExplanationResult] = await Promise.allSettled([
        apiRequest(`/api/claims/${id}`, token),
        apiRequest(`/api/claims/${id}/explanation`, token),
        apiRequest(`/api/claims/${id}/timeline`, token),
        apiRequest(`/api/review/${id}/decision`, token),
        apiRequest(`/api/review/${id}/model-explanation`, token),
      ]);
      if (claimResult.status === 'rejected') throw claimResult.reason;
      if (explanationResult.status === 'rejected') throw explanationResult.reason;
      if (timelineResult.status === 'rejected') throw timelineResult.reason;
      setClaim(claimResult.value);
      if (claimResult.value.policy_id != null) {
        const policyResult = await apiRequest(`/api/policies/${claimResult.value.policy_id}`, token).catch(() => null);
        setPolicy(policyResult);
      } else {
        setPolicy(null);
      }
      setExplanation(explanationResult.value);
      const savedExpected = explanationResult.value.expected_breakdown;
      if (savedExpected?.available) {
        const savedLines = Object.fromEntries((savedExpected.lines || []).map(line => [line.category, line.amount]));
        setPartAmounts({
          metal_amount: savedLines.metal || '0.00',
          rubber_plastic_amount: savedLines.rubber_plastic || '0.00',
          glass_amount: savedLines.glass || '0.00',
          fibreglass_amount: savedLines.fibreglass || '0.00',
          labour_amount: savedExpected.labour || '0.00',
        });
      }
      setTimeline(timelineResult.value);
      setReview(reviewResult.status === 'fulfilled' ? reviewResult.value : null);
      setFraudModelExplanation(modelExplanationResult.status === 'fulfilled' ? modelExplanationResult.value : null);
      const amountSources = availableAmountSources(explanationResult.value.extracted_documents || []);
      const preferredSource = amountSources.find(document => document.doc_type === 'invoice' && extractedAmount(document))
        || amountSources.find(document => document.doc_type === 'repair_estimate' && extractedAmount(document))
        || amountSources.find(document => document.doc_type === 'invoice')
        || amountSources.find(document => document.doc_type === 'repair_estimate');
      setSourceDocumentId(preferredSource ? String(preferredSource.document_id) : '');
      setSourceAmount(preferredSource ? extractedAmount(preferredSource) : '');
      setAdjustmentAmount('0.00');
      setApprovedAmount('');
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
    if (/\b(?:fraud\w*|risk\w*|duplicate\w*|suspicious\w*)\b/i.test(reason)) {
      setError('This reason is shown to the claimant. Please rewrite it without fraud, risk, duplicate, or suspicious wording.');
      return;
    }
    const route = review?.route || explanation?.recommendation?.route;
    const recommendedDecision = route === 'proceed' ? 'approve' : route === 'request_documents' ? 'request_documents' : null;
    const selectedDocument = availableAmountSources(explanation?.extracted_documents || [])
      .find(document => String(document.document_id) === sourceDocumentId);
    const sourceCents = parseCents(sourceAmount);
    const adjustmentCents = parseCents(adjustmentAmount);
    const approvedCents = parseCents(approvedAmount);
    const claimedCents = parseCents(review?.claimed_amount);
    const deductibleCents = parseCents(review?.policy_money?.deductible);
    const sumInsuredCents = parseCents(review?.policy_money?.sum_insured);
    const expectedCents = explanation?.expected_breakdown?.available
      ? parseCents(explanation.expected_amount) : null;
    const preview = calculatePreview(sourceCents, deductibleCents, sumInsuredCents, adjustmentCents, expectedCents);
    const calculatedCents = preview?.approved ?? null;
    const amountReasonRequired = decision === 'approve'
      && ((approvedCents !== null && claimedCents !== null && approvedCents !== claimedCents)
        || (adjustmentCents !== null && adjustmentCents !== 0n));
    const requiresReason = decision === 'reject' || amountReasonRequired
      || (recommendedDecision && decision !== recommendedDecision);
    if (decision === 'approve') {
      if (!selectedDocument || sourceCents === null || sourceCents <= 0n) {
        setError('Select an invoice or repair estimate and enter a valid reviewed amount.');
        return;
      }
      if (approvedCents === null || approvedCents < 0n) {
        setError('Enter the approved amount using up to two decimal places.');
        return;
      }
      if (calculatedCents === null || approvedCents !== calculatedCents) {
        setError(`Approved amount must match the breakdown${calculatedCents === null ? '.' : `: ${formatCents(calculatedCents)}.`}`);
        return;
      }
    }
    if (requiresReason && !reason.trim()) {
      setError(decision === 'reject'
        ? 'Enter a written reason before rejecting this claim.'
        : amountReasonRequired
          ? 'Enter a written reason because the approved amount differs from the claim or includes an adjustment.'
          : 'Enter a reason before choosing a decision that overrides the AI recommendation.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        decision,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(decision === 'approve' ? {
          approved_amount: approvedAmount,
          source_document_id: Number.parseInt(sourceDocumentId, 10),
          source_amount: sourceAmount,
          adjustment_amount: adjustmentAmount,
        } : {}),
      };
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

  async function saveExpectedAmount() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/api/review/${id}/expected-amount`, token, {
        method: 'POST', body: JSON.stringify({ source_document_id: Number(sourceDocumentId), ...partAmounts }),
      });
      setNotice(result.expected_breakdown?.available ? 'Expected amount snapshot saved.' : result.expected_breakdown?.reason || 'Expected amount unavailable.');
      await loadClaim();
    } catch (requestError) { setError(requestError.message || 'Unable to save expected amount.'); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="page"><Link className="back-btn" to="/claims">← Back to Queue</Link><div className="card loading-state">Loading claim…</div></div>;
  if (!claim) return <div className="page"><Link className="back-btn" to="/claims">← Back to Queue</Link><div className="alert alert-error">{error || 'Claim not found.'}</div></div>;

  const documentInventory = explanation?.documents || { received: [], missing: REQUIRED_DOCUMENTS };
  const documentFiles = explanation?.document_files || [];
  const findingsByPhoto = groupFindingsByPhoto(explanation?.findings || [], documentFiles);
  const extractedDocuments = explanation?.extracted_documents || [];
  const recommendation = review || explanation?.recommendation;
  const recommendationEvents = timeline.filter(event => event.action === 'recommendation_created');
  const resubmissionEvents = timeline.filter(event => event.action === 'claimant_resubmitted');
  const latestRecommendationEvent = recommendationEvents[recommendationEvents.length - 1];
  const latestResubmissionEvent = resubmissionEvents[resubmissionEvents.length - 1];
  const resubmissionAfterRecommendation = latestRecommendationEvent && latestResubmissionEvent
    && new Date(latestResubmissionEvent.logged_at).getTime() > new Date(latestRecommendationEvent.logged_at).getTime()
    ? latestResubmissionEvent : null;
  const score = review?.score_percent ?? (review?.fraud_score == null ? null : review.fraud_score * 100);
  const isFinalDecision = claim.status === 'Approved' || claim.status === 'Rejected';
  const amountSources = availableAmountSources(extractedDocuments);
  const selectedAmountSource = amountSources.find(document => String(document.document_id) === sourceDocumentId);
  const preview = calculatePreview(
    parseCents(sourceAmount), parseCents(review?.policy_money?.deductible),
    parseCents(review?.policy_money?.sum_insured), parseCents(adjustmentAmount),
    explanation?.expected_breakdown?.available ? parseCents(explanation.expected_amount) : null,
  );
  const claimExceedsSumInsured = parseCents(review?.claimed_amount) !== null
    && parseCents(review?.policy_money?.sum_insured) !== null
    && parseCents(review.claimed_amount) > parseCents(review.policy_money.sum_insured);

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
            <div className="detail-row"><span className="detail-label">Vehicle</span><span className="detail-value">{policy?.vehicle_number || '—'}</span></div>
            <div className="detail-row"><span className="detail-label">Claimed amount</span><span className="detail-value">{formatAmount(review?.claimed_amount ?? claim.claimed_amount)}{claimExceedsSumInsured && <small className="text-muted"> · Exceeds sum insured</small>}</span></div>
            <div className="detail-row"><span className="detail-label">Incident date</span><span className="detail-value">{display(claim.incident_date)}</span></div>
            <div className="claim-description">{claim.incident_description || 'No incident description provided.'}</div>
          </DetailCard>

          <DetailCard title="Damage findings">
            {findingsByPhoto.length ? findingsByPhoto.map(group => <div className="document-extraction" key={group.documentId}>
              <h4>{group.document?.original_filename || (group.documentId === 'unknown' ? 'Source photo unavailable' : `Photo ${group.documentId}`)}</h4>
              <p className="text-muted">{group.document ? `Uploaded ${display(group.document.uploaded_at)}` : 'Upload time unavailable'}</p>
              <div className="finding-list">{group.findings.map(finding => (
                <article className="finding-row" key={finding.finding_id}>
                  <div><strong>{finding.part || 'Vehicle part'}</strong><span>{finding.damage_type || 'Damage'} · {finding.severity || 'Severity not provided'}</span></div>
                  <span className={`finding-label ${finding.damage_status === 'confirmed' ? 'finding-confirmed' : finding.damage_status === 'possible' ? 'finding-possible' : 'finding-unknown'}`}>
                    {finding.damage_status === 'confirmed' ? 'Confirmed' : finding.damage_status === 'possible' ? 'Possible' : 'Needs review'}
                  </span>
                </article>
              ))}</div>
            </div>) : <p className="text-muted">No damage findings are available.</p>}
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

          <DetailCard title="Extracted document fields">
            {extractedDocuments.some(document => Object.keys(document.extracted_fields?.fields || {}).length > 0
              || document.extracted_fields?.note || document.extracted_fields?.text_layer_confidence != null) ? (
              extractedDocuments.map(document => {
                const extraction = document.extracted_fields || {};
                const fields = extraction.fields || extraction;
                const entries = Object.entries(fields).filter(([key]) => !["note", "text_layer_confidence"].includes(key));
                if (!entries.length && !extraction.note) return null;
                return <div className="document-extraction" key={document.document_id}>
                  <h4>{formatDocument(document.doc_type)}</h4>
                  {entries.map(([name, value]) => <div className="detail-row" key={name}>
                    <span className="detail-label">{name.replaceAll('_', ' ')}</span>
                    <span className="detail-value">{String(value)} <small className="text-muted">Extracted automatically, needs checking</small></span>
                  </div>)}
                  {extraction.text_layer_confidence != null && <p className="text-muted">Text-layer confidence: {extraction.text_layer_confidence}</p>}
                  {extraction.note && <p className="text-muted">{extraction.note}</p>}
                </div>;
              })
            ) : <p className="text-muted">No extracted fields are available.</p>}
          </DetailCard>

          <DetailCard title="Claim timeline">
            {timeline.length ? <div className="review-timeline">{timeline.map((event, index) => (
              <div className="review-timeline-item" key={`${event.logged_at}-${index}`}>
                <span className="timeline-dot" />
                <div><strong>{event.summary || 'The claim record was updated.'}</strong><span>{event.actor_type}{event.actor ? ` · ${event.actor}` : ''} · {display(event.logged_at)}</span>
                  {event.details && Object.keys(event.details).length > 0 && <details><summary>Technical details</summary><pre>{JSON.stringify(event.details, null, 2)}</pre></details>}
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
            {claim.status === 'Approved' && <ApprovalBreakdown
              breakdown={explanation?.decision?.approval_breakdown || review?.approval_breakdown}
              approvedAmount={explanation?.decision?.approved_amount || review?.approved_amount} />}
            <ExpectedBreakdown breakdown={explanation?.decision?.expected_breakdown} amount={explanation?.decision?.expected_amount} comparisons={explanation?.decision?.expected_comparisons} />
          </DetailCard>}
          <DetailCard title="AI recommendation">
            {recommendation ? <>
              <div className="recommendation-route">{recommendation.route.replaceAll('_', ' ')}</div>
              <p className="recommendation-reasoning">{recommendation.reasoning || 'No reasoning was provided.'}</p>
              {resubmissionAfterRecommendation && <p className="text-muted">Assessment from the first submission; the claim was resubmitted on {display(resubmissionAfterRecommendation.logged_at)}.</p>}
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

          <DetailCard title="Fraud model explanation (investigator only)">
            {fraudModelExplanation ? <div className="xai-section">
              <p>{fraudModelExplanation.main_view.headline}</p>
              <p className="text-muted">{sharedFraudCaption}</p>
              <p className="xai-subtitle">Top factors</p>
              {fraudModelExplanation.main_view.top_factors.length ? <ul className="evidence-list">
                {fraudModelExplanation.main_view.top_factors.map(factor => <li key={factor.feature}>
                  {factor.feature} {factor.effect}
                </li>)}
              </ul> : <p className="text-muted">No provided inputs are available as drivers.</p>}
              <details>
                <summary>Show technical details</summary>
                <p><strong>Ensemble rank score:</strong> {fraudModelExplanation.ensemble.score.toFixed(3)}</p>
                <p className="text-muted">{fraudModelExplanation.ensemble.description}</p>
                <p className="xai-subtitle">Per-model contributions</p>
                {fraudModelExplanation.models.map(model => <div className="document-extraction" key={model.model}>
                  <h4>{model.model} · {model.status}</h4>
                  {model.status !== 'unavailable' && <>
                    <p className="text-muted">Base value + sum of all TreeSHAP contributions = raw model output.</p>
                    <p className="text-muted">Base {model.base_value.toFixed(4)} → raw output {model.raw_output.toFixed(4)} (additivity residual {model.additivity_residual.toExponential(2)})</p>
                    {model.note && <p className="text-muted">{model.note}</p>}
                    {model.drivers.length ? <ul className="evidence-list">{model.drivers.map((driver, index) => <li key={`${driver.feature}-${index}`}>
                      {driver.feature}: {driver.contribution > 0 ? '+' : ''}{driver.contribution.toFixed(4)} ({driver.direction})
                    </li>)}</ul> : <p className="text-muted">No provided inputs are available as drivers.</p>}
                  </>}
                  {model.status === 'unavailable' && <p className="text-muted">{model.note}</p>}
                </div>)}
                <div className="document-extraction">
                  <h4>Input availability</h4>
                  <p><strong>Provided inputs</strong></p>
                  {fraudModelExplanation.input_availability.provided.length
                    ? <ul className="evidence-list">{fraudModelExplanation.input_availability.provided.map(input => <li key={input}>{input}: provided</li>)}</ul>
                    : <p className="text-muted">None</p>}
                  <p><strong>Not provided</strong></p>
                  {fraudModelExplanation.input_availability.not_provided.length
                    ? <ul className="evidence-list">{fraudModelExplanation.input_availability.not_provided.map(input => <li key={input}>{input}: not provided</li>)}</ul>
                    : <p className="text-muted">None</p>}
                </div>
                <p className="xai-subtitle">One-input-at-a-time rescoring (hypothetical)</p>
                {fraudModelExplanation.counterfactuals.length ? <ul className="evidence-list">
                  {fraudModelExplanation.counterfactuals.map((scenario, index) => <li key={`${scenario.feature}-${index}`}>
                    {scenario.feature} changed to {scenario.hypothetical_value}: ensemble rank score {scenario.ensemble_score_before.toFixed(3)} → {scenario.ensemble_score_after.toFixed(3)} ({scenario.score_change > 0 ? '+' : ''}{scenario.score_change.toFixed(3)})
                  </li>)}
                </ul> : <p className="text-muted">No actionable what-if for the inputs provided.</p>}
                <p className="text-muted">{fraudModelExplanation.approximation_note}</p>
              </details>
            </div> : <p className="text-muted">Model explanation is unavailable for this claim.</p>}
          </DetailCard>

          <DetailCard title="Explainability (XAI)">
            {explanation?.readable_xai ? <div className="xai-section">
              <p className="xai-subtitle">Checklist</p>
              <p><strong>Documents</strong></p>
              <p>Received: {explanation.readable_xai.documents.received.join(', ') || 'None recorded'}</p>
              <p>Missing: {explanation.readable_xai.documents.missing.join(', ') || 'All required document types are present.'}</p>
              <p><strong>Photo check</strong></p>
              <p>{explanation.readable_xai.duplicate_check.state === 'similar_photo_found'
                ? `A similar photo was found in claim #${explanation.readable_xai.duplicate_check.claim_id || 'unknown'}.`
                : explanation.readable_xai.duplicate_check.state === 'no_similar_photo_found'
                  ? 'No similar photo was found in the checks completed.' : 'No photo comparison has been recorded.'}</p>
              <p><strong>Damage findings</strong></p>
              <p>{explanation.readable_xai.damage_finding_summary}</p>
              {explanation.readable_xai.damage_findings_by_photo.length > 0 && <details className="xai-findings-details">
                <summary>Show findings by source photo</summary>
                {explanation.readable_xai.damage_findings_by_photo.map((group, index) => <div className="document-extraction" key={`${group.document_id ?? 'unknown'}-${index}`}>
                  <h4>{group.filename}</h4>
                  <p className="text-muted">{group.uploaded_at ? `Uploaded ${display(group.uploaded_at)}` : 'Upload time unavailable'}</p>
                  {group.findings.map((finding, findingIndex) => <p key={`${finding.finding_id ?? 'finding'}-${findingIndex}`}>{finding.sentence}</p>)}
                </div>)}
              </details>}
              <p><strong>Automated review signal</strong></p>
              <p>{explanation.readable_xai.fraud_signal.text}</p>
              <p className="text-muted">{sharedFraudCaption || explanation.readable_xai.fraud_signal.caption}</p>
              <p><strong>Start here</strong></p><p>{explanation.readable_xai.start_here}</p>
              <p className="xai-subtitle">What would change this?</p><p>{explanation.readable_xai.what_would_change}</p>
            </div> : <p className="text-muted">Explanation checklist is unavailable.</p>}
          </DetailCard>

          {recommendation && !isFinalDecision && <DetailCard title="Investigator decision">
            <div className="approval-inputs">
              <h4>Expected amount (informational)</h4>
              <p className="text-muted">Vehicle year: {policy?.vehicle_registration_year || 'Missing'} · Schedule: {policy?.depreciation_schedule_key || 'Missing'}</p>
              {Object.entries(partAmounts).map(([key, value]) => <label className="reason-label" key={key}>{key.replaceAll('_amount', '').replaceAll('_', ' ')} amount
                <input inputMode="decimal" value={value} onChange={event => setPartAmounts(current => ({ ...current, [key]: event.target.value }))} placeholder="0.00" />
              </label>)}
              <button className="btn btn-outline" disabled={busy || !sourceDocumentId} onClick={saveExpectedAmount}>Save expected amount snapshot</button>
              <ExpectedBreakdown breakdown={explanation?.expected_breakdown} amount={explanation?.expected_amount} comparisons={explanation?.expected_comparisons} />
            </div>
            <div className="approval-inputs">
              <label className="reason-label">Amount source
                <select value={sourceDocumentId} onChange={event => {
                  const selected = amountSources.find(document => String(document.document_id) === event.target.value);
                  setSourceDocumentId(event.target.value);
                  setSourceAmount(selected ? extractedAmount(selected) : '');
                }}>
                  <option value="">Select invoice or repair estimate</option>
                  {amountSources.map(document => <option key={document.document_id} value={document.document_id}>
                    {formatDocument(document.doc_type)}{document.original_filename ? ` — ${document.original_filename}` : ''}
                  </option>)}
                </select>
              </label>
              <label className="reason-label">Reviewed estimate or invoice amount
                <input inputMode="decimal" value={sourceAmount} onChange={event => setSourceAmount(event.target.value)} placeholder="0.00" />
              </label>
              <label className="reason-label">Investigator adjustment
                <input inputMode="decimal" value={adjustmentAmount} onChange={event => setAdjustmentAmount(event.target.value)} placeholder="0.00" />
              </label>
              {!explanation?.expected_breakdown?.available && <p className="text-muted">No depreciation applied: save an expected amount snapshot first</p>}
              {preview && <div className="approval-preview" aria-live="polite">
                {explanation?.expected_breakdown?.available ? <>
                  <div className="detail-row"><span className="detail-label">Expected amount after depreciation and deductibles</span><span className="detail-value">{formatCents(parseCents(explanation.expected_amount))}</span></div>
                  <div className="detail-row"><span className="detail-label">After sum insured cap</span><span className="detail-value">{formatCents(preview.capped)} (cap {formatCents(parseCents(review.policy_money.sum_insured))})</span></div>
                  <div className="detail-row"><span className="detail-label">Investigator adjustment{reason.trim() ? `: ${reason.trim()}` : ''}</span><span className="detail-value">{formatCents(parseCents(adjustmentAmount))}</span></div>
                  <div className="detail-row"><strong>Calculated approved amount</strong><strong>{formatCents(preview.approved)}</strong></div>
                  <p className="text-muted">Reviewed source: {formatDocument(selectedAmountSource?.doc_type || 'repair_estimate')} {formatAmount(sourceAmount)}</p>
                </> : <>
                  <div className="detail-row"><span className="detail-label">{formatDocument(selectedAmountSource?.doc_type || 'repair_estimate')}</span><span className="detail-value">{formatAmount(sourceAmount)}</span></div>
                  <div className="detail-row"><span className="detail-label">Policy deductible</span><span className="detail-value">− {formatCents(parseCents(review.policy_money.deductible))}</span></div>
                  <div className="detail-row"><span className="detail-label">After deductible</span><span className="detail-value">{formatCents(preview.afterDeductible)}</span></div>
                  <div className="detail-row"><span className="detail-label">Sum insured cap</span><span className="detail-value">{formatCents(preview.capped)} (cap {formatCents(parseCents(review.policy_money.sum_insured))})</span></div>
                  <div className="detail-row"><span className="detail-label">Investigator adjustment{reason.trim() ? `: ${reason.trim()}` : ''}</span><span className="detail-value">{parseCents(adjustmentAmount) === null ? '—' : formatCents(parseCents(adjustmentAmount))}</span></div>
                  <div className="detail-row"><strong>Calculated approved amount</strong><strong>{formatCents(preview.approved)}</strong></div>
                </>}
              </div>}
              <label className="reason-label">Approved amount (required)
                <input inputMode="decimal" value={approvedAmount} onChange={event => setApprovedAmount(event.target.value)} placeholder="Enter the approved amount" />
              </label>
            </div>
            <label className="reason-label">Reason {reason.trim() ? '(provided)' : '(required for rejection, amount difference, adjustment, or recommendation override)'}
              <textarea rows="4" value={reason} onChange={event => setReason(event.target.value)} placeholder="Write the reason for your decision…" />
            </label>
            <p className="text-muted">This reason is shown to the claimant.</p>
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
