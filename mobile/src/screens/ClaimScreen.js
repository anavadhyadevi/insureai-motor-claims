import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { claimSteps, claimRejectionReasons } from '../data/mockData';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

function StepCard({ step, index, isExpanded, onToggle, colors, t }) {
  return (
    <TouchableOpacity
      style={[styles.stepCard, { backgroundColor: colors.card, borderColor: colors.borderLight }, isExpanded && { borderLeftColor: Colors.secondary, borderLeftWidth: 3 }]}
      onPress={onToggle}
      activeOpacity={0.7}
    >
      <View style={styles.stepRow}>
        <View style={[styles.stepNum, isExpanded ? styles.stepNumActive : { backgroundColor: colors.borderLight }]}>
          <Text style={[styles.stepNumText, !isExpanded && { color: colors.textSecondary }]}>{index + 1}</Text>
        </View>
        <View style={styles.stepBody}>
          <Text style={[styles.stepTitle, { color: colors.text }, isExpanded && { color: Colors.secondary }]}>{step.title}</Text>
          {isExpanded && (
            <View style={styles.stepExpanded}>
              <Text style={[styles.stepDesc, { color: colors.textSecondary }]}>{step.description}</Text>
              {step.important && (
                <View style={[styles.warningBox, { backgroundColor: '#FEF3C7' }]}>
                  <Ionicons name="alert-circle" size={14} color="#D97706" />
                  <Text style={styles.warningText}>{t('important')}: {step.important}</Text>
                </View>
              )}
            </View>
          )}
        </View>
        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textLight} />
      </View>
    </TouchableOpacity>
  );
}

function RejectionBar({ reason, percentage, maxPercentage, colors }) {
  const width = (percentage / maxPercentage) * 100;
  const barColor = percentage > 15 ? Colors.error : percentage > 10 ? Colors.warning : Colors.success;
  return (
    <View style={[styles.rejRow, { borderBottomColor: colors.borderLight }]}>
      <View style={styles.rejInfo}>
        <Text style={[styles.rejReason, { color: colors.text }]}>{reason}</Text>
        <Text style={[styles.rejPct, { color: barColor }]}>{percentage}%</Text>
      </View>
      <View style={[styles.rejBarBg, { backgroundColor: colors.borderLight }]}>
        <View style={[styles.rejBarFill, { width: `${width}%`, backgroundColor: barColor }]} />
      </View>
    </View>
  );
}

export default function ClaimScreen({ navigation }) {
  const { t } = useI18n();
  const { isDark, colors } = useTheme();
  const [expandedStep, setExpandedStep] = useState(0);
  const [activeTab, setActiveTab] = useState('guide');
  const maxPercentage = Math.max(...claimRejectionReasons.map(r => r.percentage));

  const tips = [
    { icon: 'time-outline', text: t('tipIntimate') },
    { icon: 'document-text-outline', text: t('tipDocuments') },
    { icon: 'hand-left-outline', text: t('tipNoRepair') },
    { icon: 'card-outline', text: t('tipLicence') },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <Text style={styles.headerTitle}>{t('claimGuideLabel')}</Text>
        <TouchableOpacity
          style={styles.fileBtn}
          onPress={() => navigation.navigate('FileClaim')}
        >
          <Text style={styles.fileBtnText}>{t('fileClaimBtn')}</Text>
          <Ionicons name="arrow-forward" size={14} color={Colors.white} />
        </TouchableOpacity>
      </LinearGradient>

      <View style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.borderLight }]}>
        {['guide', 'reasons'].map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, { color: colors.textLight }, activeTab === tab && styles.tabTextActive]}>
              {tab === 'guide' ? t('stepByStep') : t('rejectionReasons')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {activeTab === 'guide' ? (
          <>
            <View style={[styles.introCard, { backgroundColor: isDark ? '#1A2332' : '#F0F7FF', borderColor: isDark ? '#2A3A4C' : '#DBEAFE' }]}>
              <Text style={[styles.introTitle, { color: colors.text }]}>{t('knowBeforeYouClaim')}</Text>
              <Text style={[styles.introDesc, { color: colors.textSecondary }]}>{t('knowBeforeYouClaimDesc')}</Text>
            </View>

            {claimSteps.map((step, i) => (
              <StepCard
                key={step.id}
                step={step}
                index={i}
                isExpanded={expandedStep === i}
                onToggle={() => setExpandedStep(expandedStep === i ? -1 : i)}
                colors={colors}
                t={t}
              />
            ))}

            <View style={[styles.timelineCard, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('expectedTimeline')}</Text>
              <View style={styles.timelineRow}>
                {[
                  { num: '1-2', label: t('reportAndDocument') },
                  { num: '3-5', label: t('surveyAndAssess') },
                  { num: '7-30', label: t('settlement') },
                ].map((item, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <Ionicons name="chevron-forward" size={14} color={colors.textLight} />}
                    <View style={styles.timelineItem}>
                      <Text style={styles.timelineNum}>{item.num}</Text>
                      <Text style={[styles.timelineDaysLabel, { color: colors.textLight }]}>{t('days')}</Text>
                      <Text style={[styles.timelineLabel, { color: colors.textSecondary }]}>{item.label}</Text>
                    </View>
                  </React.Fragment>
                ))}
              </View>
            </View>
          </>
        ) : (
          <>
            <View style={[styles.introCard, { backgroundColor: isDark ? '#2D2A1A' : '#FFFBEB', borderColor: isDark ? '#3D3A2A' : '#FDE68A' }]}>
              <Text style={[styles.introTitle, { color: colors.text }]}>{t('whyClaimsRejected')}</Text>
              <Text style={[styles.introDesc, { color: colors.textSecondary }]}>{t('whyClaimsRejectedDesc')}</Text>
            </View>

            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('topReasons')}</Text>
              {claimRejectionReasons.map((item, i) => (
                <RejectionBar
                  key={i}
                  reason={item.reason}
                  percentage={item.percentage}
                  maxPercentage={maxPercentage}
                  colors={colors}
                />
              ))}
            </View>

            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('proTip')}</Text>
              {tips.map((tip, i) => (
                <View key={i} style={[styles.tipRow, i < tips.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}>
                  <Ionicons name={tip.icon} size={18} color={Colors.secondary} />
                  <Text style={[styles.tipText, { color: colors.textSecondary }]}>{tip.text}</Text>
                </View>
              ))}
            </View>
          </>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
  },
  headerTitle: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: '#FFF' },
  fileBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.secondary, borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs + 2,
  },
  fileBtnText: { fontSize: FontSize.xs, fontFamily: Fonts.bold, color: '#FFF' },
  tabBar: {
    flexDirection: 'row', borderBottomWidth: 1,
  },
  tab: {
    flex: 1, alignItems: 'center', paddingVertical: Spacing.md,
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: Colors.secondary },
  tabText: { fontSize: FontSize.sm, fontFamily: Fonts.semibold },
  tabTextActive: { color: Colors.secondary },
  content: { padding: Spacing.base },
  introCard: {
    borderRadius: Radius.md, padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1,
  },
  introTitle: { fontSize: FontSize.base, fontFamily: Fonts.bold, marginBottom: 4 },
  introDesc: { fontSize: FontSize.sm, lineHeight: 20 },
  stepCard: {
    borderRadius: Radius.md, padding: Spacing.base, marginBottom: Spacing.sm,
    borderWidth: 1, ...Shadow.sm,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepNum: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    marginRight: Spacing.md,
  },
  stepNumActive: { backgroundColor: Colors.secondary },
  stepNumText: { fontSize: FontSize.sm, fontFamily: Fonts.bold, color: '#FFF' },
  stepBody: { flex: 1 },
  stepTitle: { fontSize: FontSize.base, fontFamily: Fonts.semibold, lineHeight: 28 },
  stepExpanded: { marginTop: Spacing.sm },
  stepDesc: { fontSize: FontSize.sm, lineHeight: 22 },
  warningBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    borderRadius: Radius.sm, padding: Spacing.md, marginTop: Spacing.sm,
  },
  warningText: { fontSize: FontSize.sm, color: '#92400E', flex: 1, lineHeight: 18 },
  timelineCard: {
    borderRadius: Radius.md, padding: Spacing.lg, marginTop: Spacing.sm,
    borderWidth: 1, ...Shadow.sm,
  },
  sectionLabel: { fontSize: FontSize.base, fontFamily: Fonts.bold, marginBottom: Spacing.md },
  timelineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timelineItem: { alignItems: 'center', flex: 1 },
  timelineNum: { fontSize: FontSize.lg, fontFamily: Fonts.bold, color: Colors.secondary },
  timelineDaysLabel: { fontSize: FontSize.xs, marginTop: -2 },
  timelineLabel: { fontSize: FontSize.xs, marginTop: 4, textAlign: 'center' },
  card: {
    borderRadius: Radius.md, padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, ...Shadow.sm,
  },
  rejRow: { paddingBottom: Spacing.md, marginBottom: Spacing.md, borderBottomWidth: 1 },
  rejInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.xs },
  rejReason: { fontSize: FontSize.sm, flex: 1, marginRight: Spacing.sm },
  rejPct: { fontSize: FontSize.sm, fontFamily: Fonts.bold },
  rejBarBg: { height: 6, borderRadius: 3, overflow: 'hidden' },
  rejBarFill: { height: '100%', borderRadius: 3 },
  tipRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  tipText: { fontSize: FontSize.sm, flex: 1, lineHeight: 20 },
});
