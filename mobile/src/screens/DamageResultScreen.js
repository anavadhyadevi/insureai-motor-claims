import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Image, ScrollView, TouchableOpacity,
  ActivityIndicator, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { analyseImage } from '../data/apiClient';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const FALLBACK_RESULT = {
  damageType: 'Analysis unavailable',
  severity: '—',
  severityColor: Colors.textLight,
  estimatedRepair: 'Not estimated',
  confidence: 0,
  partsAffected: [],
  recommendation: 'The backend could not complete this analysis. Please try again.',
  depreciationNote: 'The vision model does not estimate repair costs.',
};

const SEVERITY_COLORS = { Minor: Colors.success, Moderate: Colors.warning, Severe: Colors.error };

function mapApiResult(api) {
  const findings = api.findings || [];
  const topDamage = findings[0];
  const severity = topDamage?.severity ? topDamage.severity[0].toUpperCase() + topDamage.severity.slice(1) : '—';
  return {
    damageType: findings.map(f => `${f.damage} on ${f.part}`).join(', ') || 'No damage findings',
    severity,
    severityColor: SEVERITY_COLORS[severity] || Colors.warning,
    estimatedRepair: 'Not estimated',
    confidence: Math.round((topDamage?.confidence || 0) * 100),
    partsAffected: findings.map(f => ({
      name: f.part || 'Unknown part',
      damage: f.damage || 'Unknown damage',
      severity: f.severity ? f.severity[0].toUpperCase() + f.severity.slice(1) : '—',
      confidence: Math.round((f.confidence || 0) * 100),
      damageStatus: f.damage_status,
      icon: 'car',
    })),
    recommendation: api.note || 'AI findings are advisory and require human review.',
    depreciationNote: 'The vision model does not estimate repair costs.',
  };
}

function LoadingScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();
  }, [pulse]);

  return (
    <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
      <Animated.View style={[styles.loadingIconWrap, { transform: [{ scale: pulse }] }]}>
        <LinearGradient colors={Colors.gradient.primary} style={styles.loadingIconBg}>
          <Ionicons name="car" size={48} color={Colors.secondary} />
        </LinearGradient>
      </Animated.View>
      <ActivityIndicator size="large" color={Colors.secondary} style={{ marginTop: Spacing.xl }} />
      <Text style={[styles.loadingTitle, { color: colors.text }]}>{t('analyzingDamage')}</Text>
      <Text style={[styles.loadingSubtitle, { color: colors.textSecondary }]}>{t('aiInspecting')}</Text>
    </View>
  );
}

function SeverityBadge({ severity, color }) {
  return (
    <View style={[styles.severityBadge, { backgroundColor: color + '18' }]}>
      <View style={[styles.severityDot, { backgroundColor: color }]} />
      <Text style={[styles.severityText, { color }]}>{severity}</Text>
    </View>
  );
}

export default function DamageResultScreen({ route, navigation }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { imageUri } = route.params;
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState(null);
  const [apiError, setApiError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const apiResult = await analyseImage(imageUri);
        if (!cancelled) setResult(mapApiResult(apiResult));
      } catch {
        if (!cancelled) {
          setApiError(true);
          setResult(FALLBACK_RESULT);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [imageUri]);

  if (loading) return <LoadingScreen />;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('damageReport')}</Text>
        <View style={{ width: 32 }} />
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.imageCard, { backgroundColor: colors.card }]}>
          <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
          <View style={styles.confidenceBadge}>
            <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
            <Text style={styles.confidenceText}>{result.confidence}% {t('confidence')}</Text>
          </View>
        </View>

        {apiError && (
          <View style={styles.demoBanner}>
            <Ionicons name="information-circle" size={16} color={Colors.warning} />
            <Text style={styles.demoBannerText}>{t('demoMode')}</Text>
          </View>
        )}

        <View style={[styles.reportCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.reportTitle, { color: colors.text }]}>{t('damageAssessment')}</Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{t('damageType')}</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{result.damageType}</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{t('severity')}</Text>
            <SeverityBadge severity={result.severity} color={result.severityColor} />
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{t('estimatedRepairCost')}</Text>
            <Text style={[styles.infoValue, styles.costText]}>{result.estimatedRepair}</Text>
          </View>
        </View>

        <View style={[styles.partsCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('partsAffected')}</Text>
          {result.partsAffected.length === 0 ? (
            <Text style={[styles.partName, { color: colors.textSecondary }]}>No findings were returned for this image.</Text>
          ) : result.partsAffected.map((part, i) => (
            <View key={i} style={[styles.partRow, { borderBottomColor: colors.borderLight }]}>
              <View style={[styles.partIcon, { backgroundColor: colors.background }]}>
                <Ionicons name={part.icon} size={18} color={Colors.primary} />
              </View>
              <View style={styles.partDetails}>
                <Text style={[styles.partName, { color: colors.text }]}>{part.name}</Text>
                <Text style={[styles.partMeta, { color: colors.textSecondary }]}>{part.damage} · {part.confidence}%</Text>
                <Text style={[styles.partMeta, { color: part.damageStatus === 'confirmed' ? Colors.success : Colors.warning }]}>
                  {part.damageStatus === 'confirmed' ? 'Confirmed' : part.damageStatus === 'possible' ? 'Possible (sent for review)' : 'Unknown (needs review)'}
                </Text>
              </View>
              <SeverityBadge
                severity={part.severity}
                color={SEVERITY_COLORS[part.severity] || Colors.textLight}
              />
            </View>
          ))}
        </View>

        <View style={[styles.recommendCard, { backgroundColor: colors.card }]}>
          <View style={styles.recommendHeader}>
            <Ionicons name="bulb" size={20} color={Colors.secondary} />
            <Text style={[styles.recommendTitle, { color: colors.text }]}>{t('recommendation')}</Text>
          </View>
          <Text style={[styles.recommendText, { color: colors.textSecondary }]}>{result.recommendation}</Text>
          <View style={styles.depreciationNote}>
            <Ionicons name="information-circle" size={16} color={Colors.warning} />
            <Text style={styles.depreciationText}>{result.depreciationNote}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.claimButton}
          onPress={() => navigation.navigate('Claims')}
          activeOpacity={0.8}
        >
          <LinearGradient colors={['#00BFA6', '#009E8A']} style={styles.claimGradient}>
            <Ionicons name="document-text" size={20} color={Colors.white} />
            <Text style={styles.claimButtonText}>{t('fileAClaim')}</Text>
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
          <Ionicons name="camera" size={18} color={colors.textSecondary} />
          <Text style={[styles.retryText, { color: colors.textSecondary }]}>{t('checkAnother')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  backButton: { padding: Spacing.xs },
  headerTitle: { flex: 1, fontSize: FontSize.md, fontWeight: '700', color: Colors.white, textAlign: 'center' },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  loadingContainer: {
    flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center',
    padding: Spacing.xxl,
  },
  loadingIconWrap: { marginBottom: Spacing.sm },
  loadingIconBg: {
    width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center',
  },
  loadingTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text, marginTop: Spacing.lg },
  loadingSubtitle: { fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 },
  imageCard: {
    borderRadius: Radius.lg, overflow: 'hidden', marginBottom: Spacing.base, ...Shadow.md,
  },
  image: { width: '100%', height: 220 },
  confidenceBadge: {
    position: 'absolute', bottom: Spacing.sm, right: Spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: Radius.full,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs,
  },
  confidenceText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.success },
  reportCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    marginBottom: Spacing.md, ...Shadow.sm,
  },
  reportTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.base },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  infoLabel: { fontSize: FontSize.base, color: Colors.textSecondary },
  infoValue: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text, flex: 1, textAlign: 'right' },
  costText: { color: Colors.primary, fontSize: FontSize.md },
  severityBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: Radius.full,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs,
  },
  severityDot: { width: 8, height: 8, borderRadius: 4 },
  severityText: { fontSize: FontSize.sm, fontWeight: '600' },
  partsCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    marginBottom: Spacing.md, ...Shadow.sm,
  },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.md },
  partRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md,
    paddingBottom: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
  },
  partIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.background,
    alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md,
  },
  partName: { flex: 1, fontSize: FontSize.base, fontWeight: '500', color: Colors.text },
  partDetails: { flex: 1 },
  partMeta: { fontSize: FontSize.xs, marginTop: 2 },
  recommendCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    marginBottom: Spacing.xl, ...Shadow.sm,
  },
  recommendHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  recommendTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  recommendText: { fontSize: FontSize.base, color: Colors.textSecondary, lineHeight: 22, marginBottom: Spacing.md },
  depreciationNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    backgroundColor: '#FEF3C7', borderRadius: Radius.sm, padding: Spacing.md,
  },
  depreciationText: { fontSize: FontSize.sm, color: '#92400E', flex: 1, lineHeight: 18 },
  claimButton: { borderRadius: Radius.lg, overflow: 'hidden', marginBottom: Spacing.md },
  claimGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: Spacing.base, gap: Spacing.sm,
  },
  claimButtonText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.white },
  retryButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: Spacing.sm, paddingVertical: Spacing.md,
  },
  retryText: { fontSize: FontSize.base, color: Colors.textSecondary },
  demoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    backgroundColor: '#FEF3C7', borderRadius: Radius.md, padding: Spacing.md,
    marginBottom: Spacing.md, borderWidth: 1, borderColor: '#FDE68A',
  },
  demoBannerText: { fontSize: FontSize.sm, color: '#92400E', flex: 1 },
});
