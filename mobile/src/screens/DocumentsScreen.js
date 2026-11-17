import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

const docCategories = [
  {
    title: 'Vehicle Documents',
    docs: [
      { name: 'Registration Certificate (RC)', status: 'uploaded', date: '12 Mar 2024', icon: 'car-outline' },
      { name: 'PUC Certificate', status: 'expired', date: '05 Jan 2024', icon: 'leaf-outline' },
      { name: 'Fitness Certificate', status: 'not_uploaded', icon: 'checkmark-circle-outline' },
    ],
  },
  {
    title: 'Insurance Documents',
    docs: [
      { name: 'Current Policy Copy', status: 'uploaded', date: '01 Apr 2024', icon: 'shield-checkmark-outline' },
      { name: 'Previous Policy Copy', status: 'uploaded', date: '15 Mar 2023', icon: 'shield-outline' },
      { name: 'Claim Settlement Letter', status: 'not_uploaded', icon: 'document-text-outline' },
    ],
  },
  {
    title: 'Identity Documents',
    docs: [
      { name: 'Driving License', status: 'uploaded', date: '20 Feb 2024', icon: 'card-outline' },
      { name: 'Aadhaar Card', status: 'uploaded', date: '20 Feb 2024', icon: 'finger-print-outline' },
      { name: 'PAN Card', status: 'not_uploaded', icon: 'reader-outline' },
    ],
  },
];

const statusConfig = {
  uploaded: { label: 'Uploaded', color: Colors.success, bg: '#ECFDF5' },
  expired: { label: 'Expired', color: Colors.error, bg: '#FEF2F2' },
  not_uploaded: { label: 'Not uploaded', color: Colors.textLight, bg: Colors.borderLight },
};

export default function DocumentsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { vehicles } = useAuth();
  const { t } = useI18n();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('documents')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Upload banner */}
        <View style={[styles.uploadBanner, Shadow.sm, { backgroundColor: isDark ? colors.card : Colors.secondary + '08', borderColor: Colors.secondary + '20' }]}>
          <View style={styles.uploadIcon}>
            <Ionicons name="cloud-upload-outline" size={24} color={Colors.secondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.uploadTitle, { color: colors.text }]}>{t('keepDocsHandy')}</Text>
            <Text style={[styles.uploadDesc, { color: colors.textSecondary }]}>{t('uploadDocsDesc')}</Text>
          </View>
        </View>

        {docCategories.map((cat, ci) => (
          <View key={ci}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{cat.title}</Text>
            <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
              {cat.docs.map((doc, di) => {
                const status = statusConfig[doc.status];
                return (
                  <TouchableOpacity
                    key={di}
                    style={[styles.docRow, di < cat.docs.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}
                    activeOpacity={0.7}
                  >
                    <View style={styles.docIconWrap}>
                      <Ionicons name={doc.icon} size={20} color={Colors.primary} />
                    </View>
                    <View style={styles.docInfo}>
                      <Text style={[styles.docName, { color: colors.text }]}>{doc.name}</Text>
                      {doc.date && <Text style={[styles.docDate, { color: colors.textLight }]}>{doc.date}</Text>}
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: isDark ? status.color + '20' : status.bg }]}>
                      <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
                    </View>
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
  uploadBanner: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.secondary + '08',
    borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg,
    borderWidth: 1, borderColor: Colors.secondary + '20',
  },
  uploadIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: Colors.secondary + '15', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  uploadTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  uploadDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, marginTop: Spacing.md, paddingLeft: 4 },
  card: { backgroundColor: Colors.white, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight, marginBottom: Spacing.sm },
  docRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  docRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  docIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '08', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  docInfo: { flex: 1 },
  docName: { fontSize: FontSize.sm, fontFamily: Fonts.medium, color: Colors.text },
  docDate: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  statusText: { fontSize: FontSize.xs, fontFamily: Fonts.semibold },
});
