import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing, Fonts } from '../theme/colors';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';

function formatDate(value) {
  if (!value) return '—';
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyClaimsScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const { claims, policies, refreshClaims } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadClaims = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await refreshClaims();
    } catch (requestError) {
      setError(requestError.message || 'Unable to load your claims. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [refreshClaims]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  const renderClaim = (claim) => {
    const policy = policies.find((item) => Number(item.policy_id) === Number(claim.policy_id));
    const policyTitle = policy?.insurer || policy?.policy_number || `Policy #${claim.policy_id}`;

    return (
      <TouchableOpacity
        key={claim.claim_id}
        style={[styles.claimCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('ClaimDetails', { claimId: claim.claim_id })}
      >
        <View style={styles.claimTop}>
          <View style={styles.claimTitleWrap}>
            <Text style={[styles.claimTitle, { color: colors.text }]}>Claim #{claim.claim_id}</Text>
            <Text style={[styles.policyName, { color: colors.textSecondary }]} numberOfLines={1}>
              {policyTitle}{policy?.policy_number ? ` · ${policy.policy_number}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
        </View>
        {policy?.vehicle_number ? (
          <Text style={[styles.vehicle, { color: colors.textSecondary }]}>{policy.vehicle_number}</Text>
        ) : null}
        <View style={styles.claimBottom}>
          <View style={[styles.statusBadge, { backgroundColor: colors.background }]}>
            <Text style={[styles.statusText, { color: Colors.primary }]}>{claim.status || '—'}</Text>
          </View>
          <Text style={[styles.date, { color: colors.textLight }]}>{formatDate(claim.incident_date)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>My Claims</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading && claims.length === 0 ? (
          <View style={styles.messageState}>
            <ActivityIndicator color={Colors.secondary} size="large" />
            <Text style={[styles.message, { color: colors.textSecondary }]}>Loading your claims…</Text>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.messageCard, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.message, { color: Colors.error }]}>{error}</Text>
            <TouchableOpacity onPress={loadClaims} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {!loading && !error && claims.length === 0 ? (
          <View style={styles.messageState}>
            <Ionicons name="documents-outline" size={56} color={colors.textLight} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No claims yet</Text>
            <Text style={[styles.message, { color: colors.textSecondary }]}>Your submitted claims will appear here.</Text>
          </View>
        ) : null}

        {claims.map(renderClaim)}
        <View style={{ height: Spacing.xxl }} />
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
  claimCard: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base, marginBottom: Spacing.md },
  claimTop: { flexDirection: 'row', alignItems: 'center' },
  claimTitleWrap: { flex: 1, marginRight: Spacing.sm },
  claimTitle: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  policyName: { fontSize: FontSize.sm, marginTop: Spacing.xs },
  vehicle: { fontSize: FontSize.sm, marginTop: Spacing.xs },
  claimBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.md },
  statusBadge: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  statusText: { fontSize: FontSize.xs, fontFamily: Fonts.semibold },
  date: { fontSize: FontSize.sm },
  messageState: { alignItems: 'center', paddingTop: 72, paddingHorizontal: Spacing.base },
  messageCard: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base, marginBottom: Spacing.md },
  emptyTitle: { fontSize: FontSize.lg, fontFamily: Fonts.bold, marginTop: Spacing.lg },
  message: { fontSize: FontSize.base, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 },
  retryButton: { alignSelf: 'center', marginTop: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: Radius.md, backgroundColor: Colors.primary },
  retryText: { color: Colors.white, fontSize: FontSize.sm, fontFamily: Fonts.semibold },
});
