import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

const statusConfig = {
  available: { label: 'Available', color: Colors.success, bg: '#ECFDF5' },
  linked: { label: 'Linked', color: Colors.success, bg: '#ECFDF5' },
  expired: { label: 'Expired', color: Colors.error, bg: '#FEF2F2' },
  missing: { label: 'Not available', color: Colors.textLight, bg: Colors.borderLight },
};

function buildDocCategories(vehicles, policies) {
  const vehicleDocs = [];
  vehicles.forEach(v => {
    vehicleDocs.push({
      name: `Registration Certificate – ${v.regNumber || v.nickname || 'Vehicle'}`,
      status: v.regNumber ? 'available' : 'missing',
      icon: 'car-outline',
    });
  });
  if (vehicleDocs.length === 0) {
    vehicleDocs.push({ name: 'Registration Certificate (RC)', status: 'missing', icon: 'car-outline' });
  }
  vehicleDocs.push({ name: 'PUC Certificate', status: 'missing', icon: 'leaf-outline' });
  vehicleDocs.push({ name: 'Fitness Certificate', status: 'missing', icon: 'checkmark-circle-outline' });

  const insuranceDocs = [];
  const activePolicies = policies.filter(p => p.status === 'active');
  const expiredPolicies = policies.filter(p => p.status !== 'active');
  activePolicies.forEach(p => {
    const endDate = p.endDate ? new Date(p.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    insuranceDocs.push({
      name: `${p.insurer} – ${p.policyNumber}`,
      status: 'linked',
      date: endDate ? `Valid till ${endDate}` : undefined,
      icon: 'shield-checkmark-outline',
    });
  });
  expiredPolicies.forEach(p => {
    insuranceDocs.push({
      name: `${p.insurer} – ${p.policyNumber}`,
      status: 'expired',
      icon: 'shield-outline',
    });
  });
  if (insuranceDocs.length === 0) {
    insuranceDocs.push({ name: 'Policy Copy', status: 'missing', icon: 'shield-checkmark-outline' });
  }

  const identityDocs = [
    { name: 'Driving License', status: 'missing', icon: 'card-outline' },
    { name: 'Aadhaar Card', status: 'missing', icon: 'finger-print-outline' },
    { name: 'PAN Card', status: 'missing', icon: 'reader-outline' },
  ];

  return [
    { title: 'Vehicle Documents', docs: vehicleDocs },
    { title: 'Insurance Documents', docs: insuranceDocs },
    { title: 'Identity Documents', docs: identityDocs },
  ];
}

export default function DocumentsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { vehicles, policies } = useAuth();
  const { t } = useI18n();

  const docCategories = buildDocCategories(vehicles, policies);

  const handleDocPress = (doc) => {
    if (doc.status === 'missing') {
      Alert.alert('Upload Required', `${doc.name} has not been uploaded yet. Document upload will be available in a future update.`);
    } else {
      Alert.alert(doc.name, `Status: ${statusConfig[doc.status]?.label || doc.status}${doc.date ? `\n${doc.date}` : ''}`);
    }
  };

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
                const status = statusConfig[doc.status] || statusConfig.missing;
                return (
                  <TouchableOpacity
                    key={di}
                    style={[styles.docRow, di < cat.docs.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}
                    activeOpacity={0.7}
                    onPress={() => handleDocPress(doc)}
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
  docIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '08', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  docInfo: { flex: 1 },
  docName: { fontSize: FontSize.sm, fontFamily: Fonts.medium, color: Colors.text },
  docDate: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  statusText: { fontSize: FontSize.xs, fontFamily: Fonts.semibold },
});
