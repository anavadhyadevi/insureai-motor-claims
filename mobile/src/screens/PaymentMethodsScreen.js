import React from 'react';
import { View, Text, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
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
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}><Ionicons name="arrow-back" size={22} color={colors.text} /></TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('paymentMethods')}</Text>
        <View style={styles.backBtn} />
      </View>
      <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
        <View style={[styles.icon, { backgroundColor: Colors.secondary + '15' }]}><Ionicons name="card-outline" size={28} color={Colors.secondary} /></View>
        <Text style={[styles.heading, { color: colors.text }]}>Coming soon</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Payment methods will be available when secure payment processing is supported. No card, bank, or UPI details are stored in this app.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  card: { margin: Spacing.base, padding: Spacing.xl, borderWidth: 1, borderRadius: Radius.lg, alignItems: 'center' },
  icon: { width: 56, height: 56, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  heading: { fontSize: FontSize.base, fontFamily: Fonts.semibold, marginBottom: Spacing.sm },
  body: { fontSize: FontSize.sm, fontFamily: Fonts.regular, lineHeight: 20, textAlign: 'center' },
});
