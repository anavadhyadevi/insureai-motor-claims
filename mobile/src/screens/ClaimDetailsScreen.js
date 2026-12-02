import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing, Fonts } from '../theme/colors';
import { getClaimDocumentImageSource, getClaimExplanation, getClaimTimeline } from '../data/apiClient';
import { getFindingBoxRect, getOrientedImageSize } from '../data/claimFindingOverlay';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';

function displayStatus(finding) {
  if (finding.damage_status === 'confirmed') return 'Confirmed';
  if (finding.damage_status === 'possible') return 'Possible (sent for review)';
  return finding.label || 'Status unavailable';
}

function statusColor(finding) {
  if (finding.damage_status === 'confirmed') return Colors.success;
  if (finding.damage_status === 'possible') return Colors.warning;
  return Colors.secondary;
}

const DOCUMENT_NAMES = {
  claim_form: 'Claim form',
  fir: 'FIR',
  rc: 'Registration certificate',
  repair_estimate: 'Repair estimate',
  invoice: 'Invoice',
  photo: 'Photo',
};

function formatDocuments(documents = []) {
  return documents.map((document) => DOCUMENT_NAMES[document] || document).join(', ');
}

function humanizeDocumentNames(message = '') {
  return message.replace(/\b(claim_form|fir|rc|repair_estimate|invoice|photo)\b/gi,
    (document) => DOCUMENT_NAMES[document.toLowerCase()] || document);
}

function uniqueMessages(messages) {
  const seen = new Set();
  return messages
    .filter((message) => typeof message === 'string')
    .map((message) => message.trim())
    .filter((message) => {
      if (!message) return false;
      const key = message.replace(/\s+/g, ' ').toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function formatDate(value) {
  if (!value) return '—';
  const timestamp = typeof value === 'string' && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
    ? `${value}Z`
    : value;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString();
}

function formatMoney(value) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  if (!match) return '—';
  const whole = match[2];
  const grouped = whole.length > 3
    ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`
    : whole;
  return `₹${match[1]}${grouped}.${(match[3] || '').padEnd(2, '0')}`;
}

function ApprovalBreakdown({ breakdown, approvedAmount, colors }) {
  if (!breakdown) {
    return <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Breakdown unavailable for this decision</Text>;
  }
  if (breakdown.expected_amount !== null && breakdown.expected_amount !== undefined) {
    return <View style={[styles.approvalBreakdown, { borderColor: colors.borderLight }]}>
      <Text style={[styles.detailLine, styles.approvalBreakdownTitle, { color: colors.text }]}>Approved amount breakdown</Text>
      <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Expected amount after depreciation and deductibles: {formatMoney(breakdown.expected_amount)}</Text>
      <Text style={[styles.detailLine, { color: colors.textSecondary }]}>After sum insured cap: {formatMoney(breakdown.capped_amount)} (limit {formatMoney(breakdown.sum_insured)})</Text>
      <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Investigator adjustment{breakdown.adjustment_reason ? `: ${breakdown.adjustment_reason}` : ''}: {formatMoney(breakdown.adjustment_amount)}</Text>
      <Text style={[styles.detailLine, styles.approvalBreakdownTotal, { color: colors.text }]}>Approved amount: {formatMoney(approvedAmount || breakdown.approved_amount)}</Text>
      <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Reviewed source: {DOCUMENT_NAMES[breakdown.source_document_type] || 'Estimate or invoice'} {formatMoney(breakdown.source_amount)}</Text>
    </View>;
  }
  return <View style={[styles.approvalBreakdown, { borderColor: colors.borderLight }]}>
    <Text style={[styles.detailLine, styles.approvalBreakdownTitle, { color: colors.text }]}>Approved amount breakdown</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{breakdown.depreciation_note || 'No depreciation applied: save an expected amount snapshot first'}</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{DOCUMENT_NAMES[breakdown.source_document_type] || 'Estimate or invoice'}: {formatMoney(breakdown.source_amount)}</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Policy deductible: − {formatMoney(breakdown.deductible)}</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>After deductible: {formatMoney(breakdown.amount_after_deductible)}</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Sum insured cap: {formatMoney(breakdown.capped_amount)} (limit {formatMoney(breakdown.sum_insured)})</Text>
    <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Investigator adjustment: {formatMoney(breakdown.adjustment_amount)}</Text>
    {breakdown.adjustment_reason ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Adjustment reason: {breakdown.adjustment_reason}</Text> : null}
    <Text style={[styles.detailLine, styles.approvalBreakdownTotal, { color: colors.text }]}>Approved amount: {formatMoney(approvedAmount || breakdown.approved_amount)}</Text>
  </View>;
}

function groupPhotoFindings(findings = []) {
  return findings.reduce((groups, finding) => {
    if (!Number.isInteger(finding.document_id) || !Array.isArray(finding.box) || finding.box.length !== 4) {
      return groups;
    }
    groups[finding.document_id] ||= [];
    groups[finding.document_id].push(finding);
    return groups;
  }, {});
}

function FindingPhoto({ imageInfo, findings, colors, imageSourcesLoaded }) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageDimensions, setImageDimensions] = useState(null);
  const [failed, setFailed] = useState(false);
  const metadata = imageInfo?.metadata || imageDimensions;
  if (failed || (!imageInfo?.source && imageSourcesLoaded)) {
    return <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Photo preview unavailable</Text>;
  }
  if (!imageInfo?.source) return null;
  if (imageLoaded && !metadata) return <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Photo preview unavailable</Text>;
  const orientedSize = metadata
    ? getOrientedImageSize(metadata.width, metadata.height, metadata.orientation)
    : null;
  if (metadata && !orientedSize) return <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Photo preview unavailable</Text>;

  return (
    <View style={styles.photoFinding}>
      <View
        style={[styles.photoFrame, { backgroundColor: colors.background }]}
        onLayout={({ nativeEvent }) => setFrame(nativeEvent.layout)}
      >
        <Image
          source={imageInfo.source}
          style={styles.photoImage}
          resizeMode="contain"
          accessibilityLabel="Vehicle photo with damage finding locations"
          onLoad={({ nativeEvent }) => {
            setImageLoaded(true);
            const { width, height } = nativeEvent.source || {};
            if (!imageInfo.metadata && width > 0 && height > 0) {
              setImageDimensions({ width, height, orientation: 1 });
            }
          }}
          onError={({ nativeEvent }) => {
            console.error(nativeEvent.error || 'Photo image failed to load');
            setFailed(true);
          }}
        />
        {imageLoaded && metadata && findings.map((finding) => {
          const rect = getFindingBoxRect(
            finding.box, metadata.width, metadata.height,
            frame.width, frame.height, metadata.orientation,
          );
          if (!rect) return null;
          const confirmed = finding.damage_status === 'confirmed';
          const status = displayStatus(finding);
          return (
            <View
              key={finding.finding_id}
              accessible
              accessibilityLabel={`${finding.part || 'Vehicle part'}: ${finding.damage_type || 'Damage'}, ${status}`}
              pointerEvents="none"
              style={[
                styles.findingBox,
                {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height,
                  borderColor: confirmed ? Colors.success : Colors.warning,
                  borderStyle: confirmed ? 'solid' : 'dashed',
                },
              ]}
            />
          );
        })}
      </View>
      <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.xs }]}>Boxes show where our model looked, not proof of damage.</Text>
    </View>
  );
}

export default function ClaimDetailsScreen({ route, navigation }) {
  const { colors, isDark } = useTheme();
  const { notifications, refreshNotifications } = useAuth();
  const { claimId } = route.params;
  const [explanation, setExplanation] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [photoSources, setPhotoSources] = useState({});
  const [photoSourcesLoaded, setPhotoSourcesLoaded] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getClaimExplanation(claimId), getClaimTimeline(claimId), refreshNotifications()])
      .then(([report, events]) => {
        if (active) {
          setExplanation(report);
          setTimeline(events);
          setPhotoSources({});
          setPhotoSourcesLoaded(false);
          const documentIds = Object.keys(groupPhotoFindings(report?.findings || []));
          Promise.all(documentIds.map(async (documentId) => {
            try {
              return [documentId, await getClaimDocumentImageSource(claimId, documentId)];
            } catch {
              return [documentId, null];
            }
          })).then((entries) => {
            if (active) {
              setPhotoSources(Object.fromEntries(entries));
              setPhotoSourcesLoaded(true);
            }
          });
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load claim details.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [claimId, refreshNotifications]);

  const claimNotifications = notifications.filter((item) => item.claim_id === claimId);
  const recommendationMessages = explanation?.recommendation
    ? uniqueMessages([
      explanation.recommendation.route,
      explanation.recommendation.reasoning,
      ...(explanation.recommendation.evidence || []).map((item) => item.reason),
    ])
    : [];
  const hasFinalDecision = ['Approved', 'Rejected', 'Documents requested']
    .includes(explanation?.decision?.outcome);
  const photoFindings = groupPhotoFindings(explanation?.findings || []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Claim details</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.claimId, { color: colors.textSecondary }]}>Claim #{claimId}</Text>
        {loading ? <ActivityIndicator color={Colors.secondary} style={styles.loading} /> : null}
        {error ? <Text style={[styles.error, { color: Colors.error }]}>{error}</Text> : null}

        {hasFinalDecision && (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Claim decision</Text>
            <Text style={[styles.body, { color: colors.text }]}>{explanation.decision.outcome}</Text>
            <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{explanation.decision.decided_by} · {formatDate(explanation.decision.decided_at)}</Text>
            {explanation.decision.decided_by === 'Claims investigator'
              ? (explanation.decision.reason?.trim()
                ? <Text style={[styles.body, { color: colors.text, marginTop: Spacing.sm }]}>{explanation.decision.reason}</Text>
                : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>No written reason was provided. The system&apos;s assessment is shown below.</Text>)
              : null}
            {explanation.decision.outcome === 'Approved' ? <ApprovalBreakdown
              breakdown={explanation.decision.approval_breakdown}
              approvedAmount={explanation.decision.approved_amount}
              colors={colors} /> : null}
            {explanation.decision.expected_breakdown?.available ? <View style={[styles.approvalBreakdown, { borderColor: colors.borderLight }]}>
              <Text style={[styles.detailLine, styles.approvalBreakdownTitle, { color: colors.text }]}>Expected amount breakdown</Text>
              {explanation.decision.expected_breakdown.used_default_schedule ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Using default IRDAI tariff schedule</Text> : null}
              {explanation.decision.expected_breakdown.schedule_key === 'irda-motor-tariff' ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Rates follow the IRDAI motor tariff schedule but are not yet verified against this policy&apos;s wording.</Text> : null}
              {explanation.decision.expected_breakdown.illustrative ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Illustrative only—depreciation rates are unverified.</Text> : null}
              {explanation.decision.expected_breakdown.lines.map((line) => <Text key={line.category} style={[styles.detailLine, { color: colors.textSecondary }]}>{line.sentence}{line.verified ? '' : ' (Pending verification)'}</Text>)}
              <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Labour ₹{explanation.decision.expected_breakdown.labour} (no depreciation)</Text>
              <Text style={[styles.detailLine, { color: colors.text, fontFamily: Fonts.semibold }]}>Expected amount: {formatMoney(explanation.decision.expected_amount)}</Text>
              {Object.values(explanation.decision.expected_comparisons || {}).filter(Boolean).map((sentence, index) => <Text key={`expected-compare-${index}`} style={[styles.detailLine, { color: colors.textSecondary }]}>{sentence}</Text>)}
            </View> : explanation.decision.expected_breakdown ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{`Expected amount unavailable: ${explanation.decision.expected_breakdown.reason}`}</Text> : null}
            <Text style={[styles.detailLine, { color: colors.text, marginTop: Spacing.md, fontFamily: Fonts.semibold }]}>How the system assessed your claim</Text>
            {explanation.system_assessment?.length
              ? explanation.system_assessment.map((item, index) => <Text key={`assessment-${index}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>• {item}</Text>)
              : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>No additional system assessment is available.</Text>}
            <Text style={[styles.detailLine, { color: colors.text, marginTop: Spacing.md, fontFamily: Fonts.semibold }]}>What we looked at</Text>
            {explanation.findings?.length
              ? explanation.findings.map((finding) => <Text key={`decision-finding-${finding.finding_id}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>{finding.part || 'Vehicle part'} · {finding.damage_type || 'Damage'} · {displayStatus(finding)}</Text>)
              : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>No damage findings are available.</Text>}
            {explanation.documents?.received?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Documents received: {formatDocuments(explanation.documents.received)}</Text> : null}
            {explanation.documents?.missing?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Documents missing: {formatDocuments(explanation.documents.missing)}</Text> : null}
            {explanation.next_steps?.map((step, index) => <Text key={`next-${index}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Next step: {humanizeDocumentNames(step)}</Text>)}
          </View>
        )}

        {explanation?.recommendation && !hasFinalDecision && (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Claim status</Text>
            {recommendationMessages[0] ? (
              <Text style={[styles.body, { color: colors.text }]}>{recommendationMessages[0]}</Text>
            ) : null}
            {recommendationMessages.slice(1).map((message, index) => (
              <Text key={`${message}-${index}`} style={[styles.detailLine, { color: colors.textSecondary }]}>• {message}</Text>
            ))}
          </View>
        )}

        {typeof explanation?.what_would_change === 'string' && explanation.what_would_change.trim() ? (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>What could change this?</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{explanation.what_would_change}</Text>
          </View>
        ) : null}

        {!hasFinalDecision && explanation?.coverage?.map((item, index) => (
          <View key={`coverage-${index}`} style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Coverage explanation</Text>
            {uniqueMessages([item.coverage_status, item.explanation]).map((message, messageIndex) => (
              <Text key={`${message}-${messageIndex}`} style={[styles.body, { color: messageIndex === 0 ? colors.text : colors.textSecondary }]}>{message}</Text>
            ))}
          </View>
        ))}

        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Damage findings</Text>
          {explanation?.findings?.length ? explanation.findings.map((finding) => (
            <View key={finding.finding_id} style={[styles.finding, { borderBottomColor: colors.borderLight }]}>
              <Text style={[styles.findingTitle, { color: colors.text }]}>{finding.part} · {finding.damage_type}</Text>
              <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Severity: {finding.severity || '—'}</Text>
              <Text style={[styles.detailLine, { color: statusColor(finding) }]}>{displayStatus(finding)}</Text>
            </View>
          )) : (
            <Text style={[styles.body, { color: colors.textSecondary }]}>{loading ? 'Loading findings…' : 'No damage findings are available for this claim.'}</Text>
          )}
          {Object.entries(photoFindings).map(([documentId, findings]) => (
            <FindingPhoto
              key={`photo-${documentId}`}
              imageInfo={photoSources[documentId]}
              findings={findings}
              colors={colors}
              imageSourcesLoaded={photoSourcesLoaded}
            />
          ))}
        </View>

        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Notifications</Text>
          {claimNotifications.length ? claimNotifications.map((item) => (
            <View key={item.id} style={styles.notificationRow}>
              <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{item.message}</Text>
              {(item.created_at || item.date) ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{formatDate(item.created_at || item.date)}</Text> : null}
            </View>
          )) : <Text style={[styles.body, { color: colors.textSecondary }]}>No claim notifications yet.</Text>}
        </View>

        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Claim timeline</Text>
          {timeline.length ? timeline.map((event, index) => (
            <View key={`${event.action}-${index}`} style={[styles.timelineRow, { borderLeftColor: Colors.secondary }]}>
              <Text style={[styles.findingTitle, { color: colors.text }]}>{event.action.replace(/_/g, ' ')}</Text>
              <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{formatDate(event.logged_at)}</Text>
            </View>
          )) : <Text style={[styles.body, { color: colors.textSecondary }]}>{loading ? 'Loading timeline…' : 'No timeline events yet.'}</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  claimId: { fontSize: FontSize.sm, marginBottom: Spacing.md },
  loading: { marginVertical: Spacing.xl },
  error: { fontSize: FontSize.sm, marginBottom: Spacing.md },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base, marginBottom: Spacing.md },
  approvalBreakdown: { marginTop: Spacing.md, padding: Spacing.sm, borderWidth: 1, borderRadius: Radius.md },
  approvalBreakdownTitle: { fontFamily: Fonts.semibold, marginBottom: Spacing.xs },
  approvalBreakdownTotal: { fontFamily: Fonts.bold, marginTop: Spacing.xs },
  sectionTitle: { fontSize: FontSize.md, fontFamily: Fonts.bold, marginBottom: Spacing.md },
  body: { fontSize: FontSize.base, lineHeight: 22, marginBottom: Spacing.xs },
  finding: { borderBottomWidth: 1, paddingVertical: Spacing.md },
  photoFinding: { marginBottom: Spacing.md },
  photoFrame: { height: 230, width: '100%', overflow: 'hidden', borderRadius: Radius.md, position: 'relative' },
  photoImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  findingBox: { position: 'absolute', borderWidth: 2, backgroundColor: 'transparent' },
  findingTitle: { fontSize: FontSize.base, fontFamily: Fonts.semibold, marginBottom: Spacing.xs },
  detailLine: { fontSize: FontSize.sm, lineHeight: 20, marginTop: 2 },
  notificationRow: { marginBottom: Spacing.sm },
  timelineRow: { borderLeftWidth: 2, paddingLeft: Spacing.md, paddingVertical: Spacing.xs, marginBottom: Spacing.sm },
});
