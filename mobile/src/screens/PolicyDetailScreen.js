import React from 'react';
import {
  Alert, View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { policyTypes } from '../data/mockData';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

export default function PolicyDetailScreen({ route, navigation }) {
  const { isDark, colors } = useTheme();
  const { policies } = useAuth();
  const { t } = useI18n();
  const { policyId, typeId } = route.params || {};

  if (typeId) {
    const pt = policyTypes.find(t => t.id === typeId);
    if (!pt) return null;
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View style={styles.navRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.navTitle, { color: colors.text }]}>{pt.name} Insurance</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={[styles.typeHero, { backgroundColor: pt.color + '12' }]}>
            <Ionicons name={pt.icon} size={48} color={pt.color} />
            <Text style={[styles.typeHeroTitle, { color: colors.text }]}>{pt.name}</Text>
            <Text style={[styles.typeHeroSub, { color: colors.textSecondary }]}>{pt.subtitle}</Text>
          </View>
          <Text style={[styles.typeDesc, { color: colors.textSecondary }]}>{pt.description}</Text>

          <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('features')}</Text>
          {pt.features.map((f, i) => (
            <View key={i} style={styles.featureRow}>
              <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
              <Text style={[styles.featureText, { color: colors.text }]}>{f}</Text>
            </View>
          ))}

          <Text style={[styles.sectionLabel, { marginTop: Spacing.xl, color: colors.text }]}>{t('exclusions')}</Text>
          {pt.exclusions.map((e, i) => (
            <View key={i} style={styles.featureRow}>
              <Ionicons name="close-circle" size={20} color={Colors.error} />
              <Text style={[styles.featureText, { color: colors.text }]}>{e}</Text>
            </View>
          ))}

          <TouchableOpacity style={styles.ctaBtn} activeOpacity={0.85} onPress={() => navigation.navigate('PolicyAdvisor')}>
            <Text style={styles.ctaBtnText}>{t('getQuote')}</Text>
          </TouchableOpacity>
          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const policy = policies.find(p => p.id === policyId);
  if (!policy) return null;

  const formatDate = (d) => {
    if (!d) return null;
    const date = new Date(d);
    return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const startDate = formatDate(policy.startDate);
  const endDate = formatDate(policy.endDate);
  const vehicleNumber = policy.vehicleNumber || policy.vehicleName;
  const hasIdv = policy.idv !== null && policy.idv !== undefined && policy.idv !== '' && Number.isFinite(Number(policy.idv));
  const hasDeductible = policy.deductible !== null && policy.deductible !== undefined && policy.deductible !== '' && Number.isFinite(Number(policy.deductible));
  const hasNcb = policy.ncb !== null && policy.ncb !== undefined && policy.ncb !== '';
  const hasPremium = policy.premium !== null && policy.premium !== undefined && policy.premium !== '';
  const coverages = Array.isArray(policy.coverages) ? policy.coverages : [];
  const addOns = Array.isArray(policy.addOns) ? policy.addOns : [];
  const keyDetails = [
    ...(hasIdv ? [{ label: 'Sum insured (IDV)', value: `₹${Number(policy.idv).toLocaleString('en-IN')}`, icon: 'shield-outline' }] : []),
    ...(hasDeductible ? [{ label: 'Deductible', value: `₹${Number(policy.deductible).toLocaleString('en-IN')}`, icon: 'wallet-outline' }] : []),
    ...(hasNcb ? [{ label: t('ncbLabel'), value: `${policy.ncb}%`, icon: 'trending-up-outline' }] : []),
    ...(hasPremium ? [{ label: t('premiumLabel'), value: `₹${Number(policy.premium).toLocaleString('en-IN')}`, icon: 'wallet-outline' }] : []),
    ...(policy.type ? [{ label: t('typeLabel'), value: policy.type, icon: 'layers-outline' }] : []),
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <LinearGradient colors={isDark ? colors.gradient.primary : Colors.gradient.hero} style={styles.detailHeader}>
          <SafeAreaView edges={['top']}>
            <View style={styles.navRow}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
                <Ionicons name="arrow-back" size={22} color={Colors.white} />
              </TouchableOpacity>
              <Text style={[styles.navTitle, { color: Colors.white }]}>{t('policyDetails')}</Text>
              <TouchableOpacity style={[styles.backBtn, { backgroundColor: 'rgba(255,255,255,0.15)' }]} onPress={() => {
                Share.share({
                  message: `My ${policy.insurer} ${policy.type || ''} Policy\nPolicy #: ${policy.policyNumber}\nVehicle: ${vehicleNumber || 'N/A'}\nStatus: ${policy.status === 'active' ? 'Active' : 'Expired'}${endDate ? `\nValid till: ${endDate}` : ''}`,
                });
              }}>
                <Ionicons name="share-outline" size={20} color={Colors.white} />
              </TouchableOpacity>
            </View>

            <View style={styles.detailHeroContent}>
              <Text style={styles.detailInsurer}>{policy.insurer}</Text>
              <Text style={styles.detailPolicyNum}>{policy.policyNumber}</Text>
              <View style={[styles.statusBadge, { backgroundColor: policy.status === 'active' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)', alignSelf: 'flex-start', marginTop: Spacing.sm }]}>
                <View style={[styles.statusDot, { backgroundColor: policy.status === 'active' ? Colors.success : Colors.error }]} />
                <Text style={{ color: policy.status === 'active' ? Colors.success : Colors.error, fontSize: FontSize.xs, fontWeight: '600' }}>{policy.status === 'active' ? 'Active' : 'Expired'}</Text>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={styles.detailBody}>
          {/* Vehicle */}
          {vehicleNumber ? <View style={[styles.infoCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.infoCardHeader}>
              <Ionicons name="car-sport-outline" size={20} color={Colors.primary} />
              <Text style={[styles.infoCardTitle, { color: colors.textSecondary }]}>Vehicle number</Text>
            </View>
            <Text style={[styles.infoCardValue, { color: colors.text }]}>{vehicleNumber}</Text>
          </View> : null}

          {/* Key Info Grid */}
          {keyDetails.length ? <View style={styles.keyInfoGrid}>
            {keyDetails.map((item, i) => (
              <View key={i} style={[styles.keyInfoItem, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name={item.icon} size={22} color={Colors.secondary} />
                <Text style={[styles.keyInfoValue, { color: colors.text }]}>{item.value}</Text>
                <Text style={[styles.keyInfoLabel, { color: colors.textSecondary }]}>{item.label}</Text>
              </View>
            ))}
          </View> : null}

          {/* Dates */}
          {startDate || endDate ? <View style={[styles.infoCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.dateRow}>
              {startDate ? <View>
                <Text style={[styles.dateLabel, { color: colors.textLight }]}>{t('startDate')}</Text>
                <Text style={[styles.dateValue, { color: colors.text }]}>{startDate}</Text>
              </View> : null}
              {startDate && endDate ? <Ionicons name="arrow-forward" size={20} color={colors.textLight} /> : null}
              {endDate ? <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.dateLabel, { color: colors.textLight }]}>{t('endDate')}</Text>
                <Text style={[styles.dateValue, { color: colors.text }]}>{endDate}</Text>
              </View> : null}
            </View>
          </View> : null}

          {/* Coverages */}
          {coverages.length ? <>
            <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('coverages')}</Text>
            <View style={[styles.infoCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {coverages.map((c, i) => (
              <View key={i} style={[styles.coverageRow, i < policy.coverages.length - 1 && [styles.coverageBorder, { borderBottomColor: colors.border }]]}>
                <View style={styles.coverageLeft}>
                  <Ionicons name={c.covered ? 'checkmark-circle' : 'close-circle'} size={20} color={c.covered ? Colors.success : Colors.error} />
                  <Text style={[styles.coverageName, { color: colors.text }]}>{c.name}</Text>
                </View>
                <Text style={[styles.coverageLimit, { color: colors.textSecondary }]}>{c.limit}</Text>
              </View>
            ))}
            </View>
          </> : null}

          {/* Add-Ons */}
          {addOns.length ? <>
            <Text style={[styles.sectionLabel, { color: colors.text }]}>{t('addOnsLabel')}</Text>
            <View style={styles.addOnsWrap}>
            {addOns.map((a, i) => (
              <View key={i} style={styles.addOnChip}>
                <Ionicons name="checkmark" size={14} color={Colors.secondary} />
                <Text style={styles.addOnChipText}>{a}</Text>
              </View>
            ))}
            </View>
          </> : null}

          {/* Actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.actionBtn, styles.actionOutline]} activeOpacity={0.85} onPress={() => {
              Share.share({
                message: `InsureAI Policy Document\n\nInsurer: ${policy.insurer}\nPolicy #: ${policy.policyNumber}\nType: ${policy.type || 'N/A'}\nVehicle: ${vehicleNumber || 'N/A'}${hasIdv ? `\nIDV: ₹${Number(policy.idv).toLocaleString('en-IN')}` : ''}${hasPremium ? `\nPremium: ₹${Number(policy.premium).toLocaleString('en-IN')}` : ''}${hasNcb ? `\nNCB: ${policy.ncb}%` : ''}${startDate ? `\nStart: ${startDate}` : ''}${endDate ? `\nExpiry: ${endDate}` : ''}\nStatus: ${policy.status === 'active' ? 'Active' : 'Expired'}`,
              });
            }}>
              <Ionicons name="download-outline" size={20} color={Colors.primary} />
              <Text style={styles.actionOutlineText}>{t('downloadPolicy')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.actionFilled]} activeOpacity={0.85} onPress={() => navigation.navigate('ChoosePolicy', { vehicleId: policy.vehicleId })}>
              <Ionicons name="refresh-outline" size={20} color={Colors.white} />
              <Text style={styles.actionFilledText}>{t('renewPolicy')}</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.sm },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
  scrollContent: { paddingHorizontal: Spacing.base },
  detailHeader: { paddingBottom: Spacing.xxl },
  detailHeroContent: { paddingHorizontal: Spacing.base, paddingTop: Spacing.md },
  detailInsurer: { color: Colors.white, fontSize: FontSize.xl, fontWeight: '700' },
  detailPolicyNum: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.sm, marginTop: 4 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full, gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  detailBody: { marginTop: -Spacing.md, paddingHorizontal: Spacing.base },
  infoCard: { backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.borderLight },
  infoCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: Spacing.sm },
  infoCardTitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  infoCardValue: { fontSize: FontSize.md, fontWeight: '600', color: Colors.text },
  keyInfoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  keyInfoItem: { width: '48%', backgroundColor: Colors.white, borderRadius: Radius.md, padding: Spacing.md, alignItems: 'center', borderWidth: 1, borderColor: Colors.borderLight },
  keyInfoValue: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginTop: Spacing.xs },
  keyInfoLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  dateRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateLabel: { fontSize: FontSize.xs, color: Colors.textLight },
  dateValue: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text, marginTop: 2 },
  sectionLabel: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.sm, marginTop: Spacing.md },
  coverageRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.sm },
  coverageBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  coverageLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  coverageName: { fontSize: FontSize.sm, color: Colors.text, fontWeight: '500' },
  coverageLimit: { fontSize: FontSize.sm, color: Colors.textSecondary },
  addOnsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: Spacing.xl },
  addOnChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.secondary + '12', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full },
  addOnChipText: { fontSize: FontSize.sm, color: Colors.secondaryDark, fontWeight: '500' },
  actionsRow: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.md },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.md, borderRadius: Radius.md, gap: 8 },
  actionOutline: { borderWidth: 1.5, borderColor: Colors.primary },
  actionFilled: { backgroundColor: Colors.secondary },
  actionOutlineText: { fontSize: FontSize.base, fontWeight: '600', color: Colors.primary },
  actionFilledText: { fontSize: FontSize.base, fontWeight: '600', color: Colors.white },
  typeHero: { alignItems: 'center', paddingVertical: Spacing.xxl, borderRadius: Radius.xl, marginBottom: Spacing.lg },
  typeHeroTitle: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.text, marginTop: Spacing.md },
  typeHeroSub: { fontSize: FontSize.base, color: Colors.textSecondary, marginTop: 4 },
  typeDesc: { fontSize: FontSize.base, color: Colors.textSecondary, lineHeight: 24, marginBottom: Spacing.xl },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: Spacing.sm },
  featureText: { fontSize: FontSize.base, color: Colors.text, flex: 1, lineHeight: 22 },
  ctaBtn: { backgroundColor: Colors.secondary, paddingVertical: Spacing.md, borderRadius: Radius.md, alignItems: 'center', marginTop: Spacing.xxl },
  ctaBtnText: { color: Colors.white, fontSize: FontSize.md, fontWeight: '600' },
});
