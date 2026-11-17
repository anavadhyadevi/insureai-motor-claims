import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

export default function WelcomeScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  const features = [
    { icon: 'chatbubble-ellipses', label: t('smartDamage'), desc: t('smartDamageDesc') },
    { icon: 'document-text', label: t('easyClaims'), desc: t('easyClaimsDesc') },
    { icon: 'shield-checkmark', label: t('personalizedPolicy'), desc: t('personalizedPolicyDesc') },
  ];
  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.card} />

      <View style={styles.topSection}>
        <View style={styles.iconRing}>
          <Ionicons name="shield-checkmark" size={48} color={Colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.primary }]}>InsureAI</Text>
        <Text style={[styles.tagline, { color: colors.textSecondary }]}>{t('yourAIInsurance')}</Text>
      </View>

      <View style={styles.featuresSection}>
        {features.map((f, i) => (
          <View key={i} style={[styles.featureRow, { backgroundColor: colors.background }]}>
            <View style={styles.featureIcon}>
              <Ionicons name={f.icon} size={20} color={Colors.secondary} />
            </View>
            <View style={styles.featureText}>
              <Text style={[styles.featureLabel, { color: colors.text }]}>{f.label}</Text>
              <Text style={[styles.featureDesc, { color: colors.textSecondary }]}>{f.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.bottomSection}>
        <TouchableOpacity
          style={styles.primaryBtn}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Login')}
        >
          <Text style={styles.primaryBtnText}>{t('getStarted')}</Text>
          <Ionicons name="arrow-forward" size={20} color={Colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.white, paddingHorizontal: Spacing.xl },
  topSection: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 40 },
  iconRing: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: Colors.secondary + '12',
    borderWidth: 2, borderColor: Colors.secondary + '30',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: { fontSize: 36, fontFamily: Fonts.extrabold, color: Colors.primary, letterSpacing: 0.5 },
  tagline: { fontSize: FontSize.base, color: Colors.textSecondary, fontFamily: Fonts.regular, marginTop: Spacing.xs },
  featuresSection: { paddingVertical: Spacing.lg },
  featureRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.md, padding: Spacing.base, marginBottom: Spacing.sm,
  },
  featureIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.secondary + '15',
    justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md,
  },
  featureText: { flex: 1 },
  featureLabel: { fontSize: FontSize.base, fontFamily: Fonts.semibold, color: Colors.text },
  featureDesc: { fontSize: FontSize.sm, color: Colors.textSecondary, fontFamily: Fonts.regular, marginTop: 1 },
  bottomSection: { paddingBottom: 40 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl, paddingVertical: Spacing.base, gap: Spacing.sm,
  },
  primaryBtnText: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white },
});
