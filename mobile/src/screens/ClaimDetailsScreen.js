import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, Modal, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing, Fonts } from '../theme/colors';
import { getClaimDocumentImageSource, getClaimExplanation, getClaimTimeline } from '../data/apiClient';
import { getFindingBoxRect, getOrientedImageSize } from '../data/claimFindingOverlay';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { getClaim, resubmitClaim, updateClaim, uploadDocument, uploadPhoto } from '../data/apiClient';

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
  const [claimRecord, setClaimRecord] = useState(null);
  const [editing, setEditing] = useState(false);
  const [incidentDescription, setIncidentDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [addedEvidenceCount, setAddedEvidenceCount] = useState(0);
  const [editError, setEditError] = useState('');
  const [glossaryTerm, setGlossaryTerm] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([getClaimExplanation(claimId), getClaimTimeline(claimId), refreshNotifications(), getClaim(claimId)])
      .then(([report, events, , claim]) => {
        if (active) {
          setExplanation(report);
          setTimeline(events);
          setClaimRecord(claim);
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
  const documentsRequested = explanation?.decision?.outcome === 'Documents requested';
  const photoFindings = groupPhotoFindings(explanation?.findings || []);

  const startEditing = () => {
    setIncidentDescription(claimRecord?.incident_description || '');
    setAddedEvidenceCount(0);
    setEditError('');
    setEditing(true);
  };

  const addDocument = async (docType) => {
    const selected = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false,
    });
    if (selected.canceled || !selected.assets?.[0]) return;
    setUploadingEvidence(true);
    setEditError('');
    try {
      await uploadDocument(claimId, docType, selected.assets[0]);
      setAddedEvidenceCount((count) => count + 1);
    } catch (uploadError) {
      setEditError(uploadError.message || 'Unable to upload this document.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const addPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setEditError('Allow photo library access to add claim photos.');
      return;
    }
    const selected = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8,
    });
    if (selected.canceled || !selected.assets?.length) return;
    setUploadingEvidence(true);
    setEditError('');
    try {
      for (const asset of selected.assets) {
        await uploadPhoto(claimId, asset);
        setAddedEvidenceCount((count) => count + 1);
      }
    } catch (uploadError) {
      setEditError(uploadError.message || 'Unable to upload these photos.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const saveAndResubmit = async () => {
    if (!incidentDescription.trim()) {
      setEditError('Describe what happened before resubmitting.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await updateClaim(claimId, { incident_description: incidentDescription.trim() });
      await resubmitClaim(claimId);
      const [report, events, claim] = await Promise.all([
        getClaimExplanation(claimId), getClaimTimeline(claimId), getClaim(claimId),
      ]);
      setExplanation(report);
      setTimeline(events);
      setClaimRecord(claim);
      setEditing(false);
      setAddedEvidenceCount(0);
    } catch (saveError) {
      setEditError(saveError.message || 'Unable to resubmit this claim.');
    } finally {
      setSavingEdit(false);
    }
  };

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
            <Text style={[styles.sectionTitle, { color: colors.text }]}>What happened</Text>
            <Text style={[styles.body, { color: colors.text }]}>{explanation.decision.outcome}</Text>
            <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{explanation.decision.decided_by} · {formatDate(explanation.decision.decided_at)}</Text>
            <Text style={[styles.detailLine, { color: colors.text, marginTop: Spacing.md, fontFamily: Fonts.semibold }]}>Why</Text>
            {explanation.decision.decided_by === 'Claims investigator'
              ? (explanation.decision.reason?.trim()
                ? <Text style={[styles.body, { color: colors.text, marginTop: Spacing.sm }]}>{explanation.decision.reason}</Text>
                : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>{explanation.decision.outcome === 'Documents requested'
                  ? 'The investigator requested more information to continue the review.'
                  : 'The investigator recorded a decision for this claim.'}</Text>)
              : null}
            {documentsRequested ? (
              <TouchableOpacity style={styles.editResubmitButton} onPress={startEditing}>
                <Ionicons name="create-outline" size={18} color={Colors.white} />
                <Text style={styles.editResubmitText}>Edit and resubmit</Text>
              </TouchableOpacity>
            ) : null}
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
            <Text style={[styles.detailLine, { color: colors.text, marginTop: Spacing.md, fontFamily: Fonts.semibold }]}>How sure we are</Text>
            {explanation.system_assessment?.length
              ? explanation.system_assessment.map((item, index) => <Text key={`assessment-${index}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>• {item}</Text>)
              : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>No additional system assessment is available.</Text>}
            {explanation.findings?.length
              ? explanation.findings.map((finding) => <Text key={`decision-finding-${finding.finding_id}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>{finding.part || 'Vehicle part'} · {finding.damage_type || 'Damage'} · {displayStatus(finding)}</Text>)
              : <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>No damage findings are available.</Text>}
            {explanation.documents?.received?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Documents received: {formatDocuments(explanation.documents.received)}</Text> : null}
            {explanation.documents?.missing?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Documents missing: {formatDocuments(explanation.documents.missing)}</Text> : null}
            <Text style={[styles.detailLine, { color: colors.text, marginTop: Spacing.md, fontFamily: Fonts.semibold }]}>What you can do next</Text>
            {explanation.next_steps?.map((step, index) => <Text key={`next-${index}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>{humanizeDocumentNames(step)}</Text>)}
            {['Possible', 'Confirmed', 'Expected amount'].map((term) => <TouchableOpacity key={term} accessibilityRole="button" onPress={() => setGlossaryTerm(term)} style={{ paddingVertical: Spacing.xs }}><Text style={[styles.detailLine, { color: Colors.secondary }]}>{term} — tap to explain</Text></TouchableOpacity>)}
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

      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.editModal, { backgroundColor: colors.card }]}>
            <View style={styles.editHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>Edit and resubmit claim</Text>
              <TouchableOpacity onPress={() => setEditing(false)}><Ionicons name="close" size={24} color={colors.text} /></TouchableOpacity>
            </View>
            <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Update the incident description or add documents and photos requested by the investigator.</Text>
            <TextInput
              style={[styles.descriptionInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              multiline
              maxLength={2000}
              value={incidentDescription}
              onChangeText={setIncidentDescription}
              placeholder="Describe what happened"
              placeholderTextColor={colors.textLight}
              textAlignVertical="top"
            />
            <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{incidentDescription.length}/2000 characters</Text>
            <Text style={[styles.editSectionLabel, { color: colors.text }]}>Add documents</Text>
            <View style={styles.evidenceButtons}>
              {[
                ['Claim form', 'claim_form'], ['FIR', 'fir'], ['RC', 'rc'],
                ['Repair estimate', 'repair_estimate'], ['Invoice', 'invoice'],
              ].map(([label, type]) => (
                <TouchableOpacity key={type} style={[styles.evidenceButton, { borderColor: colors.border }]} onPress={() => addDocument(type)} disabled={uploadingEvidence}>
                  <Text style={[styles.evidenceButtonText, { color: colors.text }]}>{label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={[styles.evidenceButton, { borderColor: colors.border }]} onPress={addPhotos} disabled={uploadingEvidence}>
                <Text style={[styles.evidenceButtonText, { color: colors.text }]}>Add photos</Text>
              </TouchableOpacity>
            </View>
            {uploadingEvidence ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Uploading…</Text> : null}
            {addedEvidenceCount > 0 ? <Text style={[styles.detailLine, { color: Colors.success }]}>{addedEvidenceCount} new item(s) uploaded</Text> : null}
            {editError ? <Text style={[styles.detailLine, { color: Colors.error }]}>{editError}</Text> : null}
            <TouchableOpacity style={[styles.editResubmitButton, (savingEdit || uploadingEvidence) && styles.disabledButton]} onPress={saveAndResubmit} disabled={savingEdit || uploadingEvidence}>
              <Text style={styles.editResubmitText}>{savingEdit ? 'Resubmitting…' : 'Save and resubmit'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={Boolean(glossaryTerm)} transparent animationType="fade" onRequestClose={() => setGlossaryTerm(null)}>
        <View style={styles.modalBackdrop}><View style={[styles.editModal, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{glossaryTerm}</Text>
          <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{glossaryTerm === 'Possible'
            ? 'The photo check found a possible sign of damage; it needs another look.'
            : glossaryTerm === 'Confirmed'
              ? 'On our CarDD test photos, findings marked Confirmed were right about 8 in 10 times. These were test photos, not Indian claims, so this result may not apply to your claim.'
              : 'An estimate from saved repair amounts and policy deductions. It is informational and may differ from the final approved amount.'}</Text>
          <TouchableOpacity style={styles.editResubmitButton} onPress={() => setGlossaryTerm(null)}><Text style={styles.editResubmitText}>Close</Text></TouchableOpacity>
        </View></View>
      </Modal>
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
  editResubmitButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, marginTop: Spacing.md },
  editResubmitText: { color: Colors.white, fontSize: FontSize.sm, fontFamily: Fonts.semibold },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  editModal: { maxHeight: '92%', borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, padding: Spacing.base },
  editHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  descriptionInput: { minHeight: 100, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm, fontSize: FontSize.base, marginTop: Spacing.md },
  editSectionLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, marginTop: Spacing.md, marginBottom: Spacing.xs },
  evidenceButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  evidenceButton: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm },
  evidenceButtonText: { fontSize: FontSize.xs, fontFamily: Fonts.medium },
  disabledButton: { opacity: 0.55 },
});
