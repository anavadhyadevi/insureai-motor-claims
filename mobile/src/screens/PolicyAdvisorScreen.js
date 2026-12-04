import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import { scorePolicyAdvisor } from '../data/policyAdvisorScoring';

const STEPS = [
  {
    question: 'How old is your vehicle?',
    key: 'vehicleAge',
    options: [
      { label: 'Brand new', value: 'new', icon: 'sparkles-outline', desc: 'Less than 1 year' },
      { label: '1 to 3 years', value: '1-3', icon: 'time-outline', desc: 'Relatively new' },
      { label: '3 to 5 years', value: '3-5', icon: 'hourglass-outline', desc: 'Medium age' },
      { label: 'Over 5 years', value: '5+', icon: 'calendar-outline', desc: 'Older vehicle' },
    ],
  },
  {
    question: 'How do you use your car?',
    key: 'usage',
    options: [
      { label: 'Daily commute', value: 'daily', icon: 'business-outline', desc: 'Office, school, errands' },
      { label: 'Occasional drives', value: 'occasional', icon: 'sunny-outline', desc: 'Weekends, trips only' },
      { label: 'Long highway trips', value: 'highway', icon: 'speedometer-outline', desc: 'Frequent intercity travel' },
      { label: 'Mostly parked', value: 'parked', icon: 'car-outline', desc: 'Rarely driven' },
    ],
  },
  {
    question: 'Where is your car usually parked?',
    key: 'parking',
    options: [
      { label: 'Private garage', value: 'garage', icon: 'home-outline', desc: 'Covered, secure parking' },
      { label: 'Apartment basement', value: 'basement', icon: 'business-outline', desc: 'Society parking' },
      { label: 'Open street', value: 'street', icon: 'map-outline', desc: 'Roadside or open area' },
      { label: 'Office parking', value: 'office', icon: 'briefcase-outline', desc: 'Covered/uncovered at work' },
    ],
  },
  {
    question: 'What matters most to you?',
    key: 'priority',
    options: [
      { label: 'Full protection', value: 'protection', icon: 'shield-checkmark-outline', desc: 'Maximum coverage, peace of mind' },
      { label: 'Budget friendly', value: 'budget', icon: 'wallet-outline', desc: 'Only what is legally required' },
      { label: 'Balanced', value: 'balanced', icon: 'options-outline', desc: 'Good coverage at fair price' },
      { label: 'Worry-free repairs', value: 'repairs', icon: 'construct-outline', desc: 'No out-of-pocket on claims' },
    ],
  },
];

const PLAIN_ANSWER_LABELS = {
  vehicleAge: {
    'Brand new': 'brand-new vehicle',
    '1 to 3 years': 'relatively new vehicle',
    '3 to 5 years': 'moderately aged vehicle',
    'Over 5 years': 'older vehicle',
  },
  usage: {
    'Daily commute': 'daily commuting',
    'Occasional drives': 'occasional drives',
    'Long highway trips': 'long highway trips',
    'Mostly parked': 'limited driving',
  },
  parking: {
    'Private garage': 'secure garage parking',
    'Apartment basement': 'basement parking',
    'Open street': 'street parking',
    'Office parking': 'office parking',
  },
};
const PLAIN_COUNTERFACTUAL_AGE_LABELS = {
  'Brand new': 'brand new',
  '1 to 3 years': 'relatively new',
  '3 to 5 years': 'moderately old',
  'Over 5 years': 'older',
};

function getPlainAnswer(item) {
  return PLAIN_ANSWER_LABELS[item.key]?.[item.answer] || item.answer;
}

function getRecommendation(answers) {
  const { vehicleAge, usage, parking, priority } = answers;

  const scoring = scorePolicyAdvisor(answers, STEPS);
  const policyType = scoring.winner;
  let policyReason = '';
  const addOns = [];
  const addOnReasons = {};
  let estimateLow = 4500;
  let estimateHigh = 9000;

  // Policy type
  if (priority === 'budget' && vehicleAge === '5+') {
    policyReason = 'Your vehicle is older and you prefer to keep costs low. Third-party covers your legal liability.';
    estimateLow = 2000;
    estimateHigh = 2500;
  } else if (priority === 'budget') {
    policyReason = 'Third-party insurance meets the legal requirement at the lowest cost.';
    estimateLow = 2000;
    estimateHigh = 3000;
  } else {
    policyReason = 'Comprehensive covers both own damage and third-party liability, giving you complete protection.';
    estimateLow = 6000;
    estimateHigh = 12000;
  }

  // Add-ons (only for comprehensive)
  if (policyType === 'Comprehensive') {
    if (vehicleAge === 'new' || vehicleAge === '1-3') {
      addOns.push('Zero Depreciation');
      addOnReasons['Zero Depreciation'] = 'Your car is relatively new. Without this, the insurer deducts depreciation on parts during claims, and you pay the difference.';
      estimateHigh += 2500;
    }

    if (usage === 'highway' || usage === 'daily') {
      addOns.push('Roadside Assistance');
      addOnReasons['Roadside Assistance'] = 'You drive frequently. This covers towing, flat tyre, battery jump-start, and emergency fuel.';
      estimateHigh += 500;
    }

    if (parking === 'street' || parking === 'office') {
      addOns.push('Engine Protector');
      addOnReasons['Engine Protector'] = 'Open parking increases risk of water logging and engine damage, which standard policies exclude.';
      estimateHigh += 1500;
    }

    if (priority === 'protection' || priority === 'repairs') {
      addOns.push('NCB Protect');
      addOnReasons['NCB Protect'] = 'Keeps your No Claim Bonus intact even if you file a claim, saving money on future renewals.';
      estimateHigh += 800;

      if (!addOns.includes('Zero Depreciation')) {
        addOns.push('Zero Depreciation');
        addOnReasons['Zero Depreciation'] = 'Ensures full part replacement cost is covered without depreciation deduction.';
        estimateHigh += 2500;
      }
    }

    if (priority === 'repairs') {
      addOns.push('Consumable Cover');
      addOnReasons['Consumable Cover'] = 'Covers engine oil, coolant, nuts, bolts, and other consumables used during repairs.';
      estimateHigh += 400;
    }
  }

  return {
    policyType, policyReason, addOns, addOnReasons, estimateLow, estimateHigh,
    scoring,
  };
}

export default function PolicyAdvisorScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showResult, setShowResult] = useState(false);
  const [showScoringDetails, setShowScoringDetails] = useState(true);

  const currentStep = STEPS[step];
  const progress = (step + 1) / (STEPS.length + 1);

  const selectOption = (value) => {
    const updated = { ...answers, [currentStep.key]: value };
    setAnswers(updated);
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      setShowResult(true);
    }
  };

  const goBack = () => {
    if (showResult) {
      setShowScoringDetails(false);
      setShowResult(false);
    } else if (step > 0) {
      setStep(step - 1);
    } else {
      navigation.goBack();
    }
  };

  const restart = () => {
    setStep(0);
    setAnswers({});
    setShowScoringDetails(false);
    setShowResult(false);
  };

  if (showResult) {
    const rec = getRecommendation(answers);
    const winningContributions = rec.scoring.contributions[rec.policyType];
    const priorityAnswer = winningContributions.find((item) => item.key === 'priority')?.answer;
    const advantageByKey = Object.fromEntries(rec.scoring.winnerAdvantages.map((item) => [item.key, item.points]));
    const otherAnswers = winningContributions
      .filter((item) => ['vehicleAge', 'usage', 'parking'].includes(item.key) && advantageByKey[item.key] > 0)
      .sort((left, right) => advantageByKey[right.key] - advantageByKey[left.key])
      .slice(0, 2);
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle="light-content" />
        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          <LinearGradient colors={colors.gradient.primary} style={styles.resultHeader}>
            <SafeAreaView edges={['top']}>
              <TouchableOpacity style={styles.backBtn} onPress={goBack}>
                <Ionicons name="arrow-back" size={22} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.resultBadge}>
                <Ionicons name="checkmark-circle" size={20} color="#10B981" />
                <Text style={styles.resultBadgeText}>{t('yourRecommendation')}</Text>
              </View>
              <Text style={styles.resultPolicyType}>{rec.policyType}</Text>
              <View style={[styles.addOnCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight, marginTop: Spacing.md }]}>
                <Text style={[styles.addOnName, { color: colors.text, marginBottom: Spacing.sm }]}>Why this fits you</Text>
                <Text style={[styles.addOnReason, { color: colors.textSecondary, marginBottom: Spacing.xs }]}>You said {priorityAnswer}, so we recommend {rec.policyType}.</Text>
                {otherAnswers.length > 0 && (
                  <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>
                    {otherAnswers.length === 1
                      ? `Your ${getPlainAnswer(otherAnswers[0])} also helped.`
                      : `Your ${getPlainAnswer(otherAnswers[0])} and ${getPlainAnswer(otherAnswers[1])} also helped.`}
                  </Text>
                )}
                {rec.scoring.counterfactual
                  ? <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>If your {rec.scoring.counterfactual.label} were {rec.scoring.counterfactual.key === 'vehicleAge' ? PLAIN_COUNTERFACTUAL_AGE_LABELS[rec.scoring.counterfactual.answer] : rec.scoring.counterfactual.answer}, we'd recommend {rec.scoring.counterfactual.policy}.</Text>
                  : <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>No single answer change would change our recommendation.</Text>}
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => setShowScoringDetails((visible) => !visible)}
                  style={{ flexDirection: 'row', alignItems: 'center', marginTop: Spacing.sm }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showScoringDetails }}
                >
                  <Text style={[styles.addOnReason, { color: colors.textSecondary, marginRight: Spacing.xs }]}>How each answer contributes</Text>
                  <Ionicons name={showScoringDetails ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textSecondary} />
                </TouchableOpacity>
                {showScoringDetails && (
                  <View>
                    <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>Points by answer (hand-set quiz guidance, not a coverage guarantee):</Text>
                    {rec.scoring.contributions.Comprehensive.map((item, index) => (
                      <View key={item.key} style={{ marginTop: Spacing.xs }}>
                        <Text style={[styles.addOnReason, { color: colors.textSecondary }]}>{item.label}: {item.answer}</Text>
                        <Text style={[styles.addOnReason, { color: colors.textSecondary }]}>Comprehensive: +{item.points} points · Third-Party Only: +{rec.scoring.contributions['Third-Party Only'][index].points} points</Text>
                      </View>
                    ))}
                    <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>Scores: Comprehensive {rec.scoring.scores.Comprehensive}; Third-Party Only {rec.scoring.scores['Third-Party Only']}.</Text>
                    <Text style={[styles.addOnReason, { color: colors.textSecondary, marginTop: Spacing.xs }]}>{rec.scoring.alternative} scored {rec.scoring.pointGap} points lower.</Text>
                  </View>
                )}
              </View>
              <View style={styles.estimateRow}>
                <Text style={styles.estimateLabel}>{t('estimatedPremium')}</Text>
                <Text style={styles.estimateValue}>
                  Rs.{rec.estimateLow.toLocaleString('en-IN')} - Rs.{rec.estimateHigh.toLocaleString('en-IN')}
                </Text>
              </View>
            </SafeAreaView>
          </LinearGradient>

          <View style={styles.resultBody}>
            {rec.addOns.length > 0 && (
              <>
                <Text style={[styles.resultSectionTitle, { color: colors.text }]}>{t('suggestedAddOns')}</Text>
                {rec.addOns.map((addon, i) => (
                  <View key={i} style={[styles.addOnCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
                    <View style={styles.addOnHeader}>
                      <View style={styles.addOnIconWrap}>
                        <Ionicons name="add-circle" size={20} color={Colors.secondary} />
                      </View>
                      <Text style={[styles.addOnName, { color: colors.text }]}>{addon}</Text>
                    </View>
                    <Text style={[styles.addOnReason, { color: colors.textSecondary }]}>{rec.addOnReasons[addon]}</Text>
                  </View>
                ))}
              </>
            )}

            <Text style={[styles.resultSectionTitle, { color: colors.text }]}>Your Profile</Text>
            <View style={[styles.profileCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              {STEPS.map((s, i) => (
                <View key={i} style={[styles.profileRow, i < STEPS.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}>
                  <Text style={[styles.profileLabel, { color: colors.textSecondary }]}>{s.question.replace('?', '')}</Text>
                  <Text style={[styles.profileValue, { color: colors.text }]}>
                    {s.options.find(o => o.value === answers[s.key])?.label || '-'}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.resultActions}>
              <TouchableOpacity
                style={[styles.resultBtn, { backgroundColor: Colors.secondary }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Home', { screen: 'ChoosePolicy' })}
              >
                <Text style={styles.resultBtnText}>Choose This Policy</Text>
                <Ionicons name="arrow-forward" size={18} color={Colors.white} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.resultBtn, styles.resultBtnOutline]}
                activeOpacity={0.85}
                onPress={restart}
              >
                <Ionicons name="refresh" size={18} color={Colors.primary} />
                <Text style={[styles.resultBtnText, { color: Colors.primary }]}>{t('startOver')}</Text>
              </TouchableOpacity>
            </View>

            <View style={{ height: 40 }} />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />
      <LinearGradient colors={colors.gradient.primary} style={styles.questionHeader}>
        <SafeAreaView edges={['top']}>
          <View style={styles.topRow}>
            <TouchableOpacity style={styles.backBtn} onPress={goBack}>
              <Ionicons name="arrow-back" size={22} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.stepCounter}>{t('step')} {step + 1} / {STEPS.length}</Text>
          </View>

          {/* Progress bar */}
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>

          <Text style={styles.questionText}>{currentStep.question}</Text>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.optionsArea}
        contentContainerStyle={styles.optionsContent}
        showsVerticalScrollIndicator={false}
      >
        {currentStep.options.map((opt, i) => {
          const isSelected = answers[currentStep.key] === opt.value;
          return (
            <TouchableOpacity
              key={i}
              style={[
                styles.optionCard,
                Shadow.sm,
                { backgroundColor: colors.card, borderColor: colors.borderLight },
                isSelected && styles.optionCardSelected,
              ]}
              activeOpacity={0.8}
              onPress={() => selectOption(opt.value)}
            >
              <View style={[styles.optionIcon, isSelected && styles.optionIconSelected]}>
                <Ionicons
                  name={opt.icon}
                  size={24}
                  color={isSelected ? Colors.white : Colors.primary}
                />
              </View>
              <View style={styles.optionText}>
                <Text style={[styles.optionLabel, { color: colors.text }, isSelected && styles.optionLabelSelected]}>
                  {opt.label}
                </Text>
                <Text style={[styles.optionDesc, { color: colors.textSecondary }]}>{opt.desc}</Text>
              </View>
              <View style={[styles.radio, { borderColor: colors.border }, isSelected && styles.radioSelected]}>
                {isSelected && <View style={styles.radioInner} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  // Question step
  questionHeader: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingTop: Spacing.md, marginBottom: Spacing.lg },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
  },
  stepCounter: { color: 'rgba(255,255,255,0.6)', fontSize: FontSize.sm, fontFamily: Fonts.medium, marginLeft: Spacing.md },
  progressTrack: { height: 4, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 2, marginBottom: Spacing.xl },
  progressFill: { height: 4, backgroundColor: Colors.secondary, borderRadius: 2 },
  questionText: { color: Colors.white, fontSize: FontSize.xl, fontFamily: Fonts.bold, lineHeight: 32 },

  // Options
  optionsArea: { flex: 1 },
  optionsContent: { padding: Spacing.xl, paddingTop: Spacing.lg },
  optionCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.white, borderRadius: Radius.lg,
    padding: Spacing.base, marginBottom: Spacing.md,
    borderWidth: 2, borderColor: Colors.borderLight,
  },
  optionCardSelected: { borderColor: Colors.secondary, backgroundColor: Colors.secondary + '06' },
  optionIcon: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: Colors.primary + '08',
    alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md,
  },
  optionIconSelected: { backgroundColor: Colors.secondary },
  optionText: { flex: 1 },
  optionLabel: { fontSize: FontSize.base, fontFamily: Fonts.semibold, color: Colors.text },
  optionLabelSelected: { color: Colors.primary },
  optionDesc: { fontSize: FontSize.sm, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center', marginLeft: Spacing.sm,
  },
  radioSelected: { borderColor: Colors.secondary },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.secondary },

  // Result
  resultHeader: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl },
  resultBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(16,185,129,0.15)', alignSelf: 'flex-start',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full,
    marginBottom: Spacing.md, marginTop: Spacing.sm,
  },
  resultBadgeText: { color: '#10B981', fontSize: FontSize.sm, fontFamily: Fonts.semibold },
  resultPolicyType: { color: Colors.white, fontSize: FontSize.xxl, fontFamily: Fonts.bold },
  resultReason: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.base, fontFamily: Fonts.regular, marginTop: Spacing.sm, lineHeight: 22 },
  estimateRow: { marginTop: Spacing.lg, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: Radius.md, padding: Spacing.base },
  estimateLabel: { color: 'rgba(255,255,255,0.5)', fontSize: FontSize.sm, fontFamily: Fonts.medium },
  estimateValue: { color: Colors.white, fontSize: FontSize.lg, fontFamily: Fonts.bold, marginTop: 4 },

  resultBody: { padding: Spacing.xl },
  resultSectionTitle: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.text, marginBottom: Spacing.md, marginTop: Spacing.sm },

  addOnCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg,
    padding: Spacing.base, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  addOnHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  addOnIconWrap: { width: 32, height: 32, borderRadius: 10, backgroundColor: Colors.secondary + '12', alignItems: 'center', justifyContent: 'center' },
  addOnName: { fontSize: FontSize.base, fontFamily: Fonts.semibold, color: Colors.text },
  addOnReason: { fontSize: FontSize.sm, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 20 },

  profileCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg,
    padding: Spacing.base, borderWidth: 1, borderColor: Colors.borderLight,
  },
  profileRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.md },
  profileRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  profileLabel: { fontSize: FontSize.sm, fontFamily: Fonts.regular, color: Colors.textSecondary },
  profileValue: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },

  resultActions: { marginTop: Spacing.xl, gap: Spacing.md },
  resultBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: Spacing.base, borderRadius: Radius.xl, gap: Spacing.sm,
  },
  resultBtnOutline: { backgroundColor: 'transparent', borderWidth: 2, borderColor: Colors.primary + '20' },
  resultBtnText: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.white },
});
