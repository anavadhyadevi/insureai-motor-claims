import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

export default function AboutScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  const features = [
    { icon: 'scan-outline', label: t('aiDamageDetection'), desc: t('aiDamageDesc') },
    { icon: 'chatbubbles-outline', label: t('smartAssistant'), desc: t('smartAssistantDesc') },
    { icon: 'shield-checkmark-outline', label: t('policyAdvisor'), desc: t('policyAdvisorDesc') },
    { icon: 'alert-circle-outline', label: t('fraudDetection'), desc: t('fraudDetectionDesc') },
  ];

  const legalItems = [
    { icon: 'document-text-outline', label: t('termsOfService'), url: 'https://www.insureai.in/terms' },
    { icon: 'lock-closed-outline', label: t('privacyPolicy'), url: 'https://www.insureai.in/privacy' },
    { icon: 'code-slash-outline', label: t('licenses'), url: 'https://www.insureai.in/licenses' },
  ];

  const bg = isDark ? colors.background : Colors.background;
  const cardBg = isDark ? colors.card : Colors.white;
  const borderClr = isDark ? colors.border : Colors.borderLight;
  const textClr = isDark ? colors.text : Colors.text;
  const textSec = isDark ? colors.textSecondary : Colors.textSecondary;
  const textLt = isDark ? colors.textLight : Colors.textLight;
  const secClr = isDark ? colors.secondary : Colors.secondary;

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <StatusBar barStyle="light-content" />
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <LinearGradient
          colors={isDark ? colors.gradient.hero : ['#1B3A5C', '#2A5A8C']}
          style={styles.header}
        >
          <SafeAreaView edges={['top']}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={Colors.white} />
            </TouchableOpacity>

            <View style={styles.logoSection}>
              <View style={styles.logoWrap}>
                <Ionicons name="car-sport" size={32} color={Colors.white} />
              </View>
              <Text style={styles.appName}>InsureAI</Text>
              <Text style={styles.tagline}>Smart Motor Insurance, Simplified</Text>
              <View style={styles.versionBadge}>
                <Text style={styles.versionText}>{t('version')} 1.0.0</Text>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={styles.body}>
          <Text style={[styles.aboutText, { color: textSec }]}>
            {t('aboutDescription')}
          </Text>

          <Text style={[styles.sectionTitle, { color: textSec }]}>{t('aiFeaturesTitle')}</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: cardBg, borderColor: borderClr }]}>
            {features.map((f, i) => (
              <View key={i} style={[styles.featureRow, i < features.length - 1 && { borderBottomWidth: 1, borderBottomColor: borderClr }]}>
                <View style={[styles.featureIcon, { backgroundColor: secClr + '12' }]}>
                  <Ionicons name={f.icon} size={22} color={secClr} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.featureLabel, { color: textClr }]}>{f.label}</Text>
                  <Text style={[styles.featureDesc, { color: textLt }]}>{f.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: textSec }]}>Legal</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: cardBg, borderColor: borderClr }]}>
            {legalItems.map((item, i) => (
              <TouchableOpacity
                key={i}
                style={[styles.legalRow, i < legalItems.length - 1 && { borderBottomWidth: 1, borderBottomColor: borderClr }]}
                activeOpacity={0.7}
                onPress={() => Linking.openURL(item.url)}
              >
                <View style={[styles.legalIconWrap, { backgroundColor: (isDark ? colors.primary : Colors.primary) + '08' }]}>
                  <Ionicons name={item.icon} size={18} color={isDark ? colors.primary : Colors.primary} />
                </View>
                <Text style={[styles.legalLabel, { color: textClr }]}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={textLt} />
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: textSec }]}>{t('contactUs')}</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: cardBg, borderColor: borderClr }]}>
            <TouchableOpacity style={[styles.contactRow, { borderBottomWidth: 1, borderBottomColor: borderClr }]} onPress={() => Linking.openURL('mailto:support@insureai.in')}>
              <Ionicons name="mail-outline" size={18} color={textLt} />
              <Text style={[styles.contactText, { color: textClr }]}>support@insureai.in</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.contactRow, { borderBottomWidth: 1, borderBottomColor: borderClr }]} onPress={() => Linking.openURL('tel:18001234567')}>
              <Ionicons name="call-outline" size={18} color={textLt} />
              <Text style={[styles.contactText, { color: textClr }]}>1800-123-4567</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.contactRow} onPress={() => Linking.openURL('https://www.insureai.in')}>
              <Ionicons name="globe-outline" size={18} color={textLt} />
              <Text style={[styles.contactText, { color: textClr }]}>www.insureai.in</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.copyright, { color: textLt }]}>{t('madeInIndia')}</Text>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl + 10 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center', marginTop: Spacing.md },
  logoSection: { alignItems: 'center', marginTop: Spacing.xl },
  logoWrap: { width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  appName: { color: '#FFFFFF', fontSize: 28, fontFamily: Fonts.bold, marginTop: Spacing.md },
  tagline: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.base, fontFamily: Fonts.regular, marginTop: 4 },
  versionBadge: { marginTop: Spacing.md, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.full },
  versionText: { color: 'rgba(255,255,255,0.6)', fontSize: FontSize.xs, fontFamily: Fonts.medium },
  body: { padding: Spacing.xl },
  aboutText: { fontSize: FontSize.base, fontFamily: Fonts.regular, lineHeight: 24, marginBottom: Spacing.xl },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, marginTop: Spacing.md, paddingLeft: 4 },
  card: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, marginBottom: Spacing.sm },
  featureRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  featureIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  featureLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold },
  featureDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, marginTop: 1 },
  legalRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  legalIconWrap: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  legalLabel: { flex: 1, fontSize: FontSize.sm, fontFamily: Fonts.medium },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.base },
  contactText: { fontSize: FontSize.sm, fontFamily: Fonts.medium },
  copyright: { textAlign: 'center', fontSize: FontSize.xs, fontFamily: Fonts.regular, marginTop: Spacing.xl },
});
