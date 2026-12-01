import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const faqSections = [
  {
    title: 'Policy',
    icon: 'shield-checkmark-outline',
    items: [
      { q: 'What is the difference between comprehensive and third-party insurance?', a: 'Third-party insurance covers damage you cause to others and is legally mandatory. Comprehensive insurance covers both third-party liability and damage to your own vehicle from accidents, theft, fire, natural disasters, and more.' },
      { q: 'How do I renew my policy?', a: 'Go to the Policies tab, select your policy, and tap "Renew." You can pay online via UPI, card, or net banking. We send reminders 30 days before expiry.' },
      { q: 'What add-ons should I get?', a: 'It depends on your vehicle and usage. Try our Policy Advisor (Home > Help Me Choose) for a personalized recommendation. Common picks include Zero Depreciation for newer cars and Engine Protector for areas prone to waterlogging.' },
      { q: 'Can I transfer my policy to a new owner?', a: 'Yes. When you sell your vehicle, the policy can be transferred. Contact your insurer with the sale deed and new owner details. The NCB stays with you, not the vehicle.' },
    ],
  },
  {
    title: 'Claims',
    icon: 'document-text-outline',
    items: [
      { q: 'How do I file a claim?', a: 'Tap "File a Claim" from the Home screen. Upload photos of the damage, fill in the incident details, and submit. Our AI will assess the damage and guide you through the process.' },
      { q: 'How long does claim settlement take?', a: 'Cashless claims at network garages are typically settled within 3-5 working days. Reimbursement claims take 7-15 working days after all documents are submitted.' },
      { q: 'What documents do I need for a claim?', a: 'You need: policy copy, RC book, driving license, FIR (for theft/third-party), repair estimate, and photos of the damage. Our app guides you through each document.' },
      { q: 'Will filing a claim affect my NCB?', a: 'Yes, filing a claim resets your No Claim Bonus to 0%. However, if you have the NCB Protect add-on, your bonus is preserved even after one claim per year.' },
    ],
  },
  {
    title: 'Account',
    icon: 'person-outline',
    items: [
      { q: 'How do I add a second vehicle?', a: 'Go to My Vehicles from the Profile or Home screen and tap "Add Vehicle." You can insure multiple vehicles under the same account.' },
      { q: 'Is my data safe?', a: 'Yes. We use bank-grade encryption for all personal and payment data. Your documents are stored securely and never shared without your consent.' },
      { q: 'How do I delete my account?', a: 'Go to Profile > Personal Details > scroll to the bottom and tap "Delete Account." Active policies will remain valid until expiry. This action cannot be undone.' },
    ],
  },
];

export default function HelpCentreScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [expanded, setExpanded] = useState({});

  const toggle = (sectionIdx, itemIdx) => {
    const key = `${sectionIdx}-${itemIdx}`;
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('helpCentre')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.contactBanner, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <View style={styles.contactRow}>
            <TouchableOpacity style={styles.contactOption} activeOpacity={0.7} onPress={() => navigation.navigate('AI Chat')}>
              <View style={[styles.contactIcon, { backgroundColor: Colors.secondary + '15' }]}>
                <Ionicons name="chatbubbles-outline" size={22} color={Colors.secondary} />
              </View>
              <Text style={[styles.contactLabel, { color: colors.text }]}>{t('chatWithAI')}</Text>
              <Text style={[styles.contactDesc, { color: colors.textLight }]}>{t('instantAnswers')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.contactOption} activeOpacity={0.7} onPress={() => Linking.openURL('tel:18001234567')}>
              <View style={[styles.contactIcon, { backgroundColor: Colors.primary + '10' }]}>
                <Ionicons name="call-outline" size={22} color={Colors.primary} />
              </View>
              <Text style={[styles.contactLabel, { color: colors.text }]}>{t('callUs')}</Text>
              <Text style={[styles.contactDesc, { color: colors.textLight }]}>1800-123-4567</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.contactOption} activeOpacity={0.7} onPress={() => Linking.openURL('mailto:support@insureai.in')}>
              <View style={[styles.contactIcon, { backgroundColor: '#F59E0B15' }]}>
                <Ionicons name="mail-outline" size={22} color="#F59E0B" />
              </View>
              <Text style={[styles.contactLabel, { color: colors.text }]}>{t('email')}</Text>
              <Text style={[styles.contactDesc, { color: colors.textLight }]}>support@insureai</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={[styles.faqTitle, { color: colors.text }]}>{t('faq')}</Text>

        {faqSections.map((section, si) => (
          <View key={si}>
            <View style={styles.sectionHeader}>
              <Ionicons name={section.icon} size={18} color={Colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{section.title}</Text>
            </View>
            <View style={[styles.faqCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              {section.items.map((item, ii) => {
                const key = `${si}-${ii}`;
                const isOpen = expanded[key];
                return (
                  <TouchableOpacity
                    key={ii}
                    style={[styles.faqItem, ii < section.items.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}
                    activeOpacity={0.7}
                    onPress={() => toggle(si, ii)}
                  >
                    <View style={styles.faqQuestion}>
                      <Text style={[styles.faqQ, { color: colors.text }]}>{item.q}</Text>
                      <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textLight} />
                    </View>
                    {isOpen && <Text style={[styles.faqA, { color: colors.textSecondary }]}>{item.a}</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}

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
  contactBanner: { backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.xl, borderWidth: 1, borderColor: Colors.borderLight },
  contactRow: { flexDirection: 'row', justifyContent: 'space-between' },
  contactOption: { alignItems: 'center', flex: 1 },
  contactIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  contactLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  contactDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 2 },
  faqTitle: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm, marginTop: Spacing.md, paddingLeft: 4 },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  faqCard: { backgroundColor: Colors.white, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight, marginBottom: Spacing.sm },
  faqItem: { padding: Spacing.base },
  faqBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  faqQuestion: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  faqQ: { fontSize: FontSize.sm, fontFamily: Fonts.medium, color: Colors.text, flex: 1, marginRight: Spacing.sm },
  faqA: { fontSize: FontSize.sm, fontFamily: Fonts.regular, color: Colors.textSecondary, lineHeight: 20, marginTop: Spacing.sm },
});
