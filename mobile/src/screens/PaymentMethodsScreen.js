import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

export default function PaymentMethodsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('paymentMethods')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('paymentMethods')}</Text>
        <View style={[styles.optionsCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <View style={styles.comingSoonIcon}>
            <Ionicons name="time-outline" size={28} color={Colors.secondary} />
          </View>
          <Text style={[styles.comingSoonTitle, { color: colors.text }]}>Coming soon</Text>
          <Text style={[styles.comingSoonText, { color: colors.textSecondary }]}>
            Payment methods are not available yet. This screen does not collect or store payment details.
          </Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.text },
  content: { paddingHorizontal: Spacing.base },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, paddingLeft: 4 },
  methodCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white,
    borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.sm,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  methodIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  methodInfo: { flex: 1 },
  methodLabel: { fontSize: FontSize.base, fontFamily: Fonts.semibold, color: Colors.text },
  methodDetail: { fontSize: FontSize.sm, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  moreBtn: { padding: Spacing.xs },
  optionsCard: { backgroundColor: Colors.white, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight },
  comingSoonIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: Colors.secondary + '12', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: Spacing.xl },
  comingSoonTitle: { fontSize: FontSize.lg, fontFamily: Fonts.semibold, textAlign: 'center', marginTop: Spacing.md },
  comingSoonText: { fontSize: FontSize.sm, fontFamily: Fonts.regular, textAlign: 'center', lineHeight: 21, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, marginBottom: Spacing.lg },
  optionRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  optionBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  optionIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '08', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  optionLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  optionDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 1 },
  securityNote: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    backgroundColor: Colors.success + '08', borderRadius: Radius.md,
    padding: Spacing.base, marginTop: Spacing.xl,
    borderWidth: 1, borderColor: Colors.success + '20',
  },
  securityText: { flex: 1, fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 18 },
});
