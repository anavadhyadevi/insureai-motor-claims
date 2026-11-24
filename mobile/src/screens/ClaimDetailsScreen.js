import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing } from '../theme/colors';
import { getClaimExplanation, getClaimTimeline } from '../data/apiClient';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';

function displayStatus(finding) {
  return finding.label || 'Needs a second look';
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
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString();
}

export default function ClaimDetailsScreen({ route, navigation }) {
  const { colors, isDark } = useTheme();
  const { notifications, refreshNotifications } = useAuth();
  const { claimId } = route.params;
  const [explanation, setExplanation] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getClaimExplanation(claimId), getClaimTimeline(claimId), refreshNotifications()])
      .then(([report, events]) => {
        if (active) {
          setExplanation(report);
          setTimeline(events);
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

        {explanation?.decision && (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Claim decision</Text>
            <Text style={[styles.body, { color: colors.text }]}>{explanation.decision.outcome}</Text>
            <Text style={[styles.detailLine, { color: colors.textSecondary }]}>{explanation.decision.decided_by} · {formatDate(explanation.decision.decided_at)}</Text>
            {explanation.decision.reason ? <Text style={[styles.body, { color: colors.text, marginTop: Spacing.sm }]}>{explanation.decision.reason}</Text> : null}
            {explanation.documents?.received?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Documents received: {explanation.documents.received.join(', ')}</Text> : null}
            {explanation.documents?.missing?.length ? <Text style={[styles.detailLine, { color: colors.textSecondary }]}>Documents missing: {explanation.documents.missing.join(', ')}</Text> : null}
            {explanation.next_steps?.map((step, index) => <Text key={`next-${index}`} style={[styles.detailLine, { color: colors.textSecondary, marginTop: Spacing.sm }]}>Next step: {step}</Text>)}
          </View>
        )}

        {explanation?.recommendation && (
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

        {explanation?.coverage?.map((item, index) => (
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
              <Text style={[styles.detailLine, { color: finding.label === 'Detected' ? Colors.success : Colors.warning }]}>{displayStatus(finding)}</Text>
            </View>
          )) : (
            <Text style={[styles.body, { color: colors.textSecondary }]}>{loading ? 'Loading findings…' : 'No damage findings are available for this claim.'}</Text>
          )}
        </View>

        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Notifications</Text>
          {claimNotifications.length ? claimNotifications.map((item) => (
            <Text key={item.id} style={[styles.detailLine, { color: colors.textSecondary }]}>{item.message}</Text>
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
  title: { fontSize: FontSize.md, fontWeight: '700' },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  claimId: { fontSize: FontSize.sm, marginBottom: Spacing.md },
  loading: { marginVertical: Spacing.xl },
  error: { fontSize: FontSize.sm, marginBottom: Spacing.md },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base, marginBottom: Spacing.md },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', marginBottom: Spacing.md },
  body: { fontSize: FontSize.base, lineHeight: 22, marginBottom: Spacing.xs },
  finding: { borderBottomWidth: 1, paddingVertical: Spacing.md },
  findingTitle: { fontSize: FontSize.base, fontWeight: '600', marginBottom: Spacing.xs },
  detailLine: { fontSize: FontSize.sm, lineHeight: 20, marginTop: 2 },
  timelineRow: { borderLeftWidth: 2, paddingLeft: Spacing.md, paddingVertical: Spacing.xs, marginBottom: Spacing.sm },
});
