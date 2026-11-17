import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

const insurers = [
  { id: 'bajaj', name: 'Bajaj Allianz', color: '#1B3A5C' },
  { id: 'icici', name: 'ICICI Lombard', color: '#2563EB' },
  { id: 'sbi', name: 'SBI General', color: '#059669' },
];

const policyPlans = [
  {
    id: 'comprehensive',
    name: 'Comprehensive',
    subtitle: 'Full Protection',
    icon: 'shield-checkmark',
    popular: true,
    basePremium: 8450,
    features: [
      'Own damage coverage (IDV based)',
      'Third-party liability (unlimited)',
      'Personal accident cover (₹15L)',
      'Fire, theft & natural calamities',
      'Optional add-ons available',
    ],
  },
  {
    id: 'thirdparty',
    name: 'Third-Party Only',
    subtitle: 'Legal Minimum',
    icon: 'people',
    popular: false,
    basePremium: 2094,
    features: [
      'Third-party bodily injury/death',
      'Third-party property damage',
      'Personal accident cover (₹15L)',
      'Legally mandatory',
      'Fixed premium by IRDAI',
    ],
  },
  {
    id: 'ownDamage',
    name: 'Standalone OD',
    subtitle: 'Own Vehicle Only',
    icon: 'car-sport',
    popular: false,
    basePremium: 5200,
    features: [
      'Own vehicle damage coverage',
      'Fire and theft coverage',
      'Natural calamity coverage',
      'Optional add-ons available',
      'Requires separate TP policy',
    ],
  },
];

const addOns = [
  { id: 'zeroDep', name: 'Zero Depreciation', price: 1200, icon: 'trending-up-outline' },
  { id: 'engine', name: 'Engine Protector', price: 800, icon: 'cog-outline' },
  { id: 'roadside', name: 'Roadside Assistance', price: 500, icon: 'car-outline' },
  { id: 'ncb', name: 'NCB Protect', price: 600, icon: 'ribbon-outline' },
  { id: 'tyre', name: 'Tyre Safeguard', price: 700, icon: 'ellipse-outline' },
  { id: 'consumable', name: 'Consumable Cover', price: 450, icon: 'flask-outline' },
];

export default function ChoosePolicyScreen({ navigation, route }) {
  const { isDark, colors } = useTheme();
  const { addPolicy, vehicles } = useAuth();
  const { t } = useI18n();
  const vehicleId = route.params?.vehicleId;
  const isFromOnboarding = route.params?.fromOnboarding;
  const vehicle = vehicles.find(v => v.id === vehicleId);

  const [selectedInsurer, setSelectedInsurer] = useState('bajaj');
  const [selectedPlan, setSelectedPlan] = useState('comprehensive');
  const [selectedAddOns, setSelectedAddOns] = useState(['zeroDep', 'roadside']);
  const [step, setStep] = useState(1);

  const plan = policyPlans.find(p => p.id === selectedPlan);
  const insurer = insurers.find(i => i.id === selectedInsurer);
  const addOnTotal = addOns
    .filter(a => selectedAddOns.includes(a.id))
    .reduce((sum, a) => sum + a.price, 0);
  const totalPremium = (plan?.basePremium || 0) + addOnTotal;

  const toggleAddOn = (id) => {
    setSelectedAddOns(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    const today = new Date();
    const endDate = new Date(today);
    endDate.setFullYear(endDate.getFullYear() + 1);

    addPolicy(vehicleId, {
      insurer: insurer.name,
      type: plan.name,
      policyNumber: `${selectedInsurer.toUpperCase()}-PKG-${today.getFullYear()}-${String(Math.floor(Math.random() * 999999)).padStart(6, '0')}`,
      vehicleName: vehicle ? `${vehicle.manufacturer} ${vehicle.model}` : 'Vehicle',
      startDate: today.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
      premium: totalPremium,
      idv: 520000,
      ncb: 0,
      status: 'active',
      addOns: addOns.filter(a => selectedAddOns.includes(a.id)).map(a => a.name),
      coverages: [
        { name: 'Own Damage', limit: '₹5,20,000 (IDV)', covered: selectedPlan !== 'thirdparty' },
        { name: 'Third-Party Liability', limit: 'Unlimited', covered: selectedPlan !== 'ownDamage' },
        { name: 'Personal Accident', limit: '₹15,00,000', covered: true },
        { name: 'Fire & Theft', limit: 'Covered under OD', covered: selectedPlan !== 'thirdparty' },
        { name: 'Natural Calamities', limit: 'Covered under OD', covered: selectedPlan !== 'thirdparty' },
      ],
    });
    if (isFromOnboarding) {
      navigation.replace('Main');
    } else {
      navigation.goBack();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={isDark ? colors.background : '#1B3A5C'} />

      <LinearGradient colors={isDark ? colors.gradient.primary : ['#1B3A5C', '#2A5A8C']} style={styles.headerBg}>
        <TouchableOpacity style={styles.backBtn} onPress={() => {
          if (step > 1) setStep(step - 1);
          else navigation.goBack();
        }}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {step === 1 ? t('chooseInsurer') : step === 2 ? t('selectPlan') : t('addOnsLabel')}
        </Text>
        <Text style={styles.headerSubtitle}>
          {vehicle ? `${vehicle.manufacturer} ${vehicle.model} · ${vehicle.regNumber}` : `${t('step')} ${step} / 3`}
        </Text>
        <View style={styles.stepRow}>
          {[1, 2, 3].map(s => (
            <View key={s} style={[styles.stepDot, s <= step && styles.stepDotActive]} />
          ))}
        </View>
      </LinearGradient>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {step === 1 && (
          <>
            {insurers.map(ins => (
              <TouchableOpacity
                key={ins.id}
                style={[styles.insurerCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }, selectedInsurer === ins.id && styles.insurerCardActive]}
                activeOpacity={0.8}
                onPress={() => setSelectedInsurer(ins.id)}
              >
                <View style={[styles.insurerIcon, { backgroundColor: ins.color + '15' }]}>
                  <Ionicons name="shield-checkmark" size={28} color={ins.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.insurerName, { color: colors.text }]}>{ins.name}</Text>
                  <Text style={[styles.insurerSub, { color: colors.textSecondary }]}>Private Car Package Policy</Text>
                </View>
                <View style={[styles.radio, { borderColor: colors.border }, selectedInsurer === ins.id && styles.radioActive]}>
                  {selectedInsurer === ins.id && <View style={styles.radioInner} />}
                </View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {step === 2 && (
          <>
            {policyPlans.map(p => (
              <TouchableOpacity
                key={p.id}
                style={[styles.planCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }, selectedPlan === p.id && styles.planCardActive]}
                activeOpacity={0.8}
                onPress={() => setSelectedPlan(p.id)}
              >
                {p.popular && (
                  <View style={styles.popularBadge}>
                    <Text style={styles.popularText}>Most Popular</Text>
                  </View>
                )}
                <View style={styles.planHeader}>
                  <View style={[styles.planIcon, { backgroundColor: Colors.secondary + '15' }]}>
                    <Ionicons name={p.icon} size={24} color={Colors.secondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.planName, { color: colors.text }]}>{p.name}</Text>
                    <Text style={[styles.planSub, { color: colors.textSecondary }]}>{p.subtitle}</Text>
                  </View>
                  <View>
                    <Text style={styles.planPrice}>₹{p.basePremium.toLocaleString('en-IN')}</Text>
                    <Text style={[styles.planPriceLabel, { color: colors.textSecondary }]}>{t('perYear')}</Text>
                  </View>
                </View>
                <View style={styles.planFeatures}>
                  {p.features.map((f, i) => (
                    <View key={i} style={styles.featureRow}>
                      <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                      <Text style={[styles.featureText, { color: colors.textSecondary }]}>{f}</Text>
                    </View>
                  ))}
                </View>
                <View style={[styles.radio, { position: 'absolute', top: 16, right: 16, borderColor: colors.border }, selectedPlan === p.id && styles.radioActive]}>
                  {selectedPlan === p.id && <View style={styles.radioInner} />}
                </View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <View style={[styles.summaryCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.summaryTitle, { color: colors.text }]}>Policy Summary</Text>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Insurer</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>{insurer?.name}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Plan</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>{plan?.name}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Base Premium</Text>
                <Text style={[styles.summaryValue, { color: colors.text }]}>₹{plan?.basePremium.toLocaleString('en-IN')}</Text>
              </View>
            </View>

            <Text style={[styles.sectionLabel, { color: colors.text }]}>Choose Add-Ons</Text>
            {selectedPlan === 'thirdparty' ? (
              <View style={[styles.noAddOnCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="information-circle-outline" size={24} color={colors.textSecondary} />
                <Text style={[styles.noAddOnText, { color: colors.textSecondary }]}>Add-ons are not available with Third-Party Only plans</Text>
              </View>
            ) : (
              addOns.map(a => {
                const selected = selectedAddOns.includes(a.id);
                return (
                  <TouchableOpacity
                    key={a.id}
                    style={[styles.addOnCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.border }, selected && styles.addOnCardActive]}
                    activeOpacity={0.8}
                    onPress={() => toggleAddOn(a.id)}
                  >
                    <View style={[styles.addOnIcon, { backgroundColor: selected ? Colors.secondary + '15' : Colors.background }]}>
                      <Ionicons name={a.icon} size={20} color={selected ? Colors.secondary : Colors.textSecondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.addOnName, { color: colors.text }]}>{a.name}</Text>
                      <Text style={[styles.addOnPrice, { color: colors.textSecondary }]}>+₹{a.price.toLocaleString('en-IN')}/yr</Text>
                    </View>
                    <View style={[styles.checkbox, { borderColor: colors.border }, selected && styles.checkboxActive]}>
                      {selected && <Ionicons name="checkmark" size={14} color={Colors.white} />}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Bottom Bar */}
      <View style={[styles.bottomBar, Shadow.lg, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        {step === 3 && (
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>{t('total')} {t('premiumLabel')}</Text>
            <Text style={styles.totalValue}>₹{totalPremium.toLocaleString('en-IN')}/yr</Text>
          </View>
        )}
        <TouchableOpacity
          style={styles.continueBtn}
          activeOpacity={0.85}
          onPress={() => {
            if (step < 3) setStep(step + 1);
            else handleConfirm();
          }}
        >
          <Text style={styles.continueBtnText}>
            {step < 3 ? t('continueText') : t('buyPolicy')}
          </Text>
          <Ionicons name={step < 3 ? 'arrow-forward' : 'checkmark-circle'} size={20} color={Colors.white} />
        </TouchableOpacity>
        {isFromOnboarding && step === 1 && (
          <TouchableOpacity style={styles.skipLink} onPress={() => isFromOnboarding ? navigation.replace('Main') : navigation.goBack()}>
            <Text style={[styles.skipLinkText, { color: colors.textSecondary }]}>Skip for now</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  headerBg: {
    paddingTop: 50, paddingBottom: 24, paddingHorizontal: Spacing.xl,
    borderBottomLeftRadius: Radius.xxl, borderBottomRightRadius: Radius.xxl,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md,
  },
  headerTitle: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.white },
  headerSubtitle: { fontSize: FontSize.sm, color: 'rgba(255,255,255,0.6)', marginTop: Spacing.xs },
  stepRow: { flexDirection: 'row', gap: 8, marginTop: Spacing.md },
  stepDot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  stepDotActive: { backgroundColor: Colors.secondary },
  content: { padding: Spacing.xl, paddingTop: Spacing.lg },

  insurerCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white,
    borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1.5, borderColor: Colors.borderLight,
  },
  insurerCardActive: { borderColor: Colors.secondary, backgroundColor: Colors.secondary + '05' },
  insurerIcon: { width: 52, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  insurerName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  insurerSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, justifyContent: 'center', alignItems: 'center' },
  radioActive: { borderColor: Colors.secondary },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.secondary },

  planCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    marginBottom: Spacing.md, borderWidth: 1.5, borderColor: Colors.borderLight,
  },
  planCardActive: { borderColor: Colors.secondary, backgroundColor: Colors.secondary + '05' },
  popularBadge: {
    alignSelf: 'flex-start', backgroundColor: Colors.accent + '20',
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.full, marginBottom: Spacing.sm,
  },
  popularText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.accent },
  planHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
  planIcon: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  planName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  planSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 1 },
  planPrice: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.primary, textAlign: 'right' },
  planPriceLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'right' },
  planFeatures: { gap: 6 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  featureText: { fontSize: FontSize.sm, color: Colors.textSecondary },

  summaryCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.borderLight,
  },
  summaryTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  summaryLabel: { fontSize: FontSize.base, color: Colors.textSecondary },
  summaryValue: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text },

  sectionLabel: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text, marginBottom: Spacing.md },

  noAddOnCard: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  noAddOnText: { flex: 1, fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 20 },

  addOnCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white,
    borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm,
    borderWidth: 1.5, borderColor: Colors.borderLight,
  },
  addOnCardActive: { borderColor: Colors.secondary + '60', backgroundColor: Colors.secondary + '05' },
  addOnIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  addOnName: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text },
  addOnPrice: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 1 },
  checkbox: {
    width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: Colors.border,
    justifyContent: 'center', alignItems: 'center',
  },
  checkboxActive: { backgroundColor: Colors.secondary, borderColor: Colors.secondary },

  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: Colors.white, paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md, paddingBottom: Spacing.xxl,
    borderTopWidth: 1, borderTopColor: Colors.borderLight,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.md },
  totalLabel: { fontSize: FontSize.base, color: Colors.textSecondary },
  totalValue: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.primary },
  continueBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.secondary, borderRadius: Radius.xl,
    paddingVertical: Spacing.base, gap: Spacing.sm,
  },
  continueBtnText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.white },
  skipLink: { alignItems: 'center', paddingTop: Spacing.md },
  skipLinkText: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: '600' },
});
