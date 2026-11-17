import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const defaultPrefs = {
  policyReminders: true,
  claimUpdates: true,
  paymentAlerts: true,
  promotions: false,
  pucExpiry: true,
  fitnessExpiry: true,
  pushEnabled: true,
  emailEnabled: true,
  smsEnabled: false,
};

export default function NotificationPrefsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [prefs, setPrefs] = useState(defaultPrefs);

  const toggle = (key) => setPrefs(p => ({ ...p, [key]: !p[key] }));

  const ToggleRow = ({ label, desc, prefKey, icon }) => (
    <View style={styles.toggleRow}>
      <View style={styles.toggleIcon}>
        <Ionicons name={icon} size={20} color={Colors.primary} />
      </View>
      <View style={styles.toggleInfo}>
        <Text style={[styles.toggleLabel, { color: colors.text }]}>{label}</Text>
        {desc && <Text style={[styles.toggleDesc, { color: colors.textLight }]}>{desc}</Text>}
      </View>
      <Switch
        value={prefs[prefKey]}
        onValueChange={() => toggle(prefKey)}
        trackColor={{ false: colors.border, true: Colors.secondary + '60' }}
        thumbColor={prefs[prefKey] ? Colors.secondary : isDark ? '#555' : '#f4f3f4'}
      />
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('notificationSettings')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('alerts')}</Text>
        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <ToggleRow icon="shield-checkmark-outline" label={t('policyReminders')} desc={t('policyRemindersDesc')} prefKey="policyReminders" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="document-text-outline" label={t('claimUpdates')} desc={t('claimUpdatesDesc')} prefKey="claimUpdates" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="card-outline" label={t('paymentAlerts')} desc={t('paymentAlertsDesc')} prefKey="paymentAlerts" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="megaphone-outline" label={t('offersAndPromotions')} desc={t('offersDesc')} prefKey="promotions" />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('vehicleReminders')}</Text>
        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <ToggleRow icon="leaf-outline" label={t('pucExpiry')} desc={t('pucExpiryDesc')} prefKey="pucExpiry" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="checkmark-circle-outline" label={t('fitnessCertificate')} desc={t('fitnessDesc')} prefKey="fitnessExpiry" />
        </View>

        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('channels')}</Text>
        <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <ToggleRow icon="phone-portrait-outline" label={t('pushNotifications')} desc={t('pushDesc')} prefKey="pushEnabled" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="mail-outline" label={t('email')} desc={t('emailDesc')} prefKey="emailEnabled" />
          <View style={[styles.divider, { backgroundColor: colors.borderLight }]} />
          <ToggleRow icon="chatbox-outline" label={t('sms')} desc={t('smsDesc')} prefKey="smsEnabled" />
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
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, marginTop: Spacing.lg, paddingLeft: 4 },
  card: { backgroundColor: Colors.white, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight },
  toggleRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  toggleIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '08', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  toggleInfo: { flex: 1, marginRight: Spacing.sm },
  toggleLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  toggleDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 2 },
  divider: { height: 1, backgroundColor: Colors.borderLight, marginLeft: 60 },
});
