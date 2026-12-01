import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const savedMethods = [
  { id: '1', type: 'upi', label: 'Google Pay', detail: 'user@okaxis', icon: 'phone-portrait-outline', color: '#4285F4' },
  { id: '2', type: 'card', label: 'HDFC Debit Card', detail: '**** **** **** 4521', icon: 'card-outline', color: '#1B3A5C' },
];

const otherOptions = [
  { label: 'Add UPI ID', icon: 'phone-portrait-outline', desc: 'Pay directly from your bank' },
  { label: 'Add Debit/Credit Card', icon: 'card-outline', desc: 'Visa, Mastercard, Rupay' },
  { label: 'Net Banking', icon: 'globe-outline', desc: 'All major banks supported' },
];

export default function PaymentMethodsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  const handleMoreMenu = (method) => {
    Alert.alert(method.label, method.detail, [
      { text: 'Set as Default', onPress: () => Alert.alert('Done', `${method.label} set as default`) },
      { text: 'Remove', style: 'destructive', onPress: () => Alert.alert('Removed', `${method.label} removed`) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleAddPayment = (option) => {
    Alert.alert(option.label, `${option.desc}.\n\nThis feature will be available once payment integration is set up.`, [{ text: 'OK' }]);
  };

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
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('savedMethods')}</Text>
        {savedMethods.map(m => (
          <View key={m.id} style={[styles.methodCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <View style={[styles.methodIcon, { backgroundColor: m.color + '12' }]}>
              <Ionicons name={m.icon} size={22} color={m.color} />
            </View>
            <View style={styles.methodInfo}>
              <Text style={[styles.methodLabel, { color: colors.text }]}>{m.label}</Text>
              <Text style={[styles.methodDetail, { color: colors.textSecondary }]}>{m.detail}</Text>
            </View>
            <TouchableOpacity style={styles.moreBtn} onPress={() => handleMoreMenu(m)}>
              <Ionicons name="ellipsis-vertical" size={18} color={colors.textLight} />
            </TouchableOpacity>
          </View>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: Spacing.xl, color: colors.textSecondary }]}>{t('addPaymentMethod')}</Text>
        <View style={[styles.optionsCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          {otherOptions.map((opt, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.optionRow, i < otherOptions.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}
              activeOpacity={0.7}
              onPress={() => handleAddPayment(opt)}
            >
              <View style={styles.optionIconWrap}>
                <Ionicons name={opt.icon} size={20} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.optionLabel, { color: colors.text }]}>{opt.label}</Text>
                <Text style={[styles.optionDesc, { color: colors.textLight }]}>{opt.desc}</Text>
              </View>
              <Ionicons name="add-circle-outline" size={22} color={Colors.secondary} />
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.securityNote, Shadow.sm, { backgroundColor: isDark ? colors.card : Colors.success + '08', borderColor: Colors.success + '20' }]}>
          <Ionicons name="lock-closed" size={16} color={Colors.success} />
          <Text style={[styles.securityText, { color: colors.textSecondary }]}>
            Your payment info is encrypted and stored securely. We never store your full card number.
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
