import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n, supportedLanguages } from '../data/i18n';

export default function ProfileScreen({ navigation }) {
  const { user, vehicles, policies, logout } = useAuth();
  const { isDark, toggleDark, colors } = useTheme();
  const { locale, t } = useI18n();
  const currentUser = user || { name: 'User', email: '', memberSince: '' };

  const handleLogout = () => {
    logout();
    navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  };

  const currentLangName = supportedLanguages.find(l => l.code === locale)?.name || 'English';

  const bg = isDark ? colors.background : Colors.background;
  const cardBg = isDark ? colors.card : Colors.white;
  const borderClr = isDark ? colors.border : Colors.borderLight;
  const textClr = isDark ? colors.text : Colors.text;
  const textSec = isDark ? colors.textSecondary : Colors.textSecondary;
  const textLt = isDark ? colors.textLight : Colors.textLight;
  const primaryClr = isDark ? colors.primary : Colors.primary;
  const secClr = isDark ? colors.secondary : Colors.secondary;

  const menuSections = [
    {
      title: t('account'),
      items: [
        { label: t('personalDetails'), icon: 'person-outline', screen: 'PersonalDetails' },
        { label: t('myVehicles'), icon: 'car-outline', screen: 'MyVehicles' },
        { label: t('documents'), icon: 'folder-outline', screen: 'Documents' },
        { label: t('paymentMethods'), icon: 'card-outline', screen: 'PaymentMethods' },
      ],
    },
    {
      title: t('preferences'),
      items: [
        { label: t('notifications'), icon: 'notifications-outline', screen: 'NotificationPrefs' },
        { label: t('language'), icon: 'language-outline', screen: 'Language', value: currentLangName },
        { label: t('darkMode'), icon: 'moon-outline', toggle: true },
      ],
    },
    {
      title: t('support'),
      items: [
        { label: t('helpCentre'), icon: 'help-circle-outline', screen: 'HelpCentre' },
        { label: t('chatWithUs'), icon: 'chatbubble-outline', tab: 'AI Chat' },
        { label: t('rateTheApp'), icon: 'star-outline', screen: 'RateApp' },
        { label: t('aboutInsureAI'), icon: 'information-circle-outline', screen: 'About' },
      ],
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" />
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <LinearGradient colors={isDark ? colors.gradient.hero : Colors.gradient.hero} style={styles.header}>
          <SafeAreaView edges={['top']}>
            <Text style={styles.headerTitle}>{t('profile')}</Text>
            <View style={styles.profileRow}>
              <View style={styles.avatarWrap}>
                <LinearGradient colors={isDark ? colors.gradient.secondary : Colors.gradient.secondary} style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {currentUser.name.split(' ').map(n => n[0]).join('')}
                  </Text>
                </LinearGradient>
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{currentUser.name}</Text>
                <Text style={styles.profileEmail}>{currentUser.email}</Text>
                <View style={styles.memberRow}>
                  <Ionicons name="calendar-outline" size={13} color="rgba(255,255,255,0.6)" />
                  <Text style={styles.memberSince}>{t('memberSince')} {currentUser.memberSince}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('PersonalDetails')}>
                <Ionicons name="create-outline" size={18} color={Colors.white} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={[styles.statsCard, Shadow.md, { backgroundColor: cardBg, borderColor: borderClr }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: primaryClr }]}>{vehicles.length}</Text>
            <Text style={[styles.statLabel, { color: textSec }]}>{t('vehicles')}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: borderClr }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: primaryClr }]}>{policies.length}</Text>
            <Text style={[styles.statLabel, { color: textSec }]}>{t('policies')}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: borderClr }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: primaryClr }]}>{policies.length > 0 ? 1 : 0}</Text>
            <Text style={[styles.statLabel, { color: textSec }]}>{t('claims')}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: borderClr }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: isDark ? colors.success : Colors.success }]}>{policies[0]?.ncb || 0}%</Text>
            <Text style={[styles.statLabel, { color: textSec }]}>NCB</Text>
          </View>
        </View>

        <View style={styles.menuArea}>
          {menuSections.map((section, si) => (
            <View key={si} style={styles.menuSection}>
              <Text style={[styles.menuSectionTitle, { color: textSec }]}>{section.title}</Text>
              <View style={[styles.menuCard, Shadow.sm, { backgroundColor: cardBg, borderColor: borderClr }]}>
                {section.items.map((item, ii) => (
                  <TouchableOpacity
                    key={ii}
                    style={[styles.menuItem, ii < section.items.length - 1 && { borderBottomWidth: 1, borderBottomColor: borderClr }]}
                    activeOpacity={0.7}
                    onPress={() => {
                      if (item.toggle) return;
                      if (item.screen) navigation.navigate(item.screen);
                      else if (item.tab) navigation.getParent()?.navigate(item.tab);
                    }}
                  >
                    <View style={styles.menuItemLeft}>
                      <View style={[styles.menuIconWrap, { backgroundColor: primaryClr + '08' }]}>
                        <Ionicons name={item.icon} size={20} color={primaryClr} />
                      </View>
                      <Text style={[styles.menuItemLabel, { color: textClr }]}>{item.label}</Text>
                    </View>
                    {item.value ? (
                      <Text style={[styles.menuItemValue, { color: textSec }]}>{item.value}</Text>
                    ) : item.toggle ? (
                      <Switch
                        value={isDark}
                        onValueChange={toggleDark}
                        trackColor={{ false: borderClr, true: secClr + '60' }}
                        thumbColor={isDark ? secClr : '#f4f3f4'}
                      />
                    ) : (
                      <Ionicons name="chevron-forward" size={18} color={textLt} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          <TouchableOpacity
            style={[styles.logoutBtn, Shadow.sm, { backgroundColor: cardBg, borderColor: (isDark ? colors.error : Colors.error) + '20' }]}
            activeOpacity={0.85}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color={isDark ? colors.error : Colors.error} />
            <Text style={[styles.logoutText, { color: isDark ? colors.error : Colors.error }]}>{t('logOut')}</Text>
          </TouchableOpacity>

          <Text style={[styles.version, { color: textLt }]}>InsureAI v1.0.0</Text>
          <View style={{ height: 100 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingBottom: Spacing.xxl + 40, paddingHorizontal: Spacing.base },
  headerTitle: { color: '#FFFFFF', fontSize: FontSize.xl, fontFamily: Fonts.bold, textAlign: 'center', paddingTop: Spacing.md },
  profileRow: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xl },
  avatarWrap: { marginRight: Spacing.md },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: FontSize.xl, fontFamily: Fonts.bold },
  profileInfo: { flex: 1 },
  profileName: { color: '#FFFFFF', fontSize: FontSize.lg, fontFamily: Fonts.bold },
  profileEmail: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.sm, fontFamily: Fonts.regular, marginTop: 2 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  memberSince: { color: 'rgba(255,255,255,0.6)', fontSize: FontSize.xs, fontFamily: Fonts.regular },
  editBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  statsCard: { flexDirection: 'row', marginHorizontal: Spacing.base, marginTop: -36, borderRadius: Radius.lg, padding: Spacing.lg, borderWidth: 1 },
  statItem: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: FontSize.lg, fontFamily: Fonts.bold },
  statLabel: { fontSize: FontSize.xs, fontFamily: Fonts.regular, marginTop: 2 },
  statDivider: { width: 1, height: 32 },
  menuArea: { paddingHorizontal: Spacing.base, paddingTop: Spacing.lg },
  menuSection: { marginBottom: Spacing.lg },
  menuSectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, paddingLeft: 4 },
  menuCard: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1 },
  menuItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.md + 2, paddingHorizontal: Spacing.md },
  menuItemLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  menuIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuItemLabel: { fontSize: FontSize.base, fontFamily: Fonts.medium },
  menuItemValue: { fontSize: FontSize.sm, fontFamily: Fonts.regular },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: Radius.lg, paddingVertical: Spacing.md, marginTop: Spacing.sm, borderWidth: 1 },
  logoutText: { fontSize: FontSize.base, fontFamily: Fonts.semibold },
  version: { textAlign: 'center', fontSize: FontSize.xs, fontFamily: Fonts.regular, marginTop: Spacing.lg },
});
