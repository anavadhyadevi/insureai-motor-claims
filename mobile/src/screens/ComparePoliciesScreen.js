import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import { policyTypes } from '../data/mockData';

const COMPARE_ROWS = [
  { label: 'Own Damage Cover', comp: true, tp: false, od: true },
  { label: 'Third-Party Liability', comp: true, tp: true, od: false },
  { label: 'Personal Accident', comp: true, tp: true, od: false },
  { label: 'Fire & Theft', comp: true, tp: false, od: true },
  { label: 'Natural Calamities', comp: true, tp: false, od: true },
  { label: 'Riot & Strike', comp: true, tp: false, od: true },
  { label: 'Add-Ons Available', comp: true, tp: false, od: true },
  { label: 'Premium', comp: 'High', tp: 'Low (Fixed)', od: 'Medium' },
  { label: 'Legal Requirement', comp: 'TP portion mandatory', tp: 'Mandatory', od: 'Needs separate TP' },
];

function CellValue({ value, colors }) {
  if (value === true) return <Ionicons name="checkmark-circle" size={20} color={Colors.success} />;
  if (value === false) return <Ionicons name="close-circle" size={20} color={Colors.error} />;
  return <Text style={[styles.cellText, { color: colors.text }]}>{value}</Text>;
}

export default function ComparePoliciesScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  const bg = colors.background;
  const cardBg = colors.card;
  const borderColor = colors.border;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('comparePolicies')}</Text>
        <View style={{ width: 32 }} />
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Column Headers */}
        <View style={[styles.headerRow, { backgroundColor: cardBg, borderColor }]}>
          <View style={styles.labelCol}>
            <Text style={[styles.colHeader, { color: colors.textSecondary }]}>{t('features')}</Text>
          </View>
          {policyTypes.map(pt => (
            <View key={pt.id} style={styles.valueCol}>
              <View style={[styles.colIcon, { backgroundColor: pt.color + '15' }]}>
                <Ionicons name={pt.icon} size={18} color={pt.color} />
              </View>
              <Text style={[styles.colName, { color: colors.text }]} numberOfLines={2}>{pt.name}</Text>
            </View>
          ))}
        </View>

        {/* Comparison Rows */}
        {COMPARE_ROWS.map((row, i) => (
          <View
            key={i}
            style={[
              styles.row,
              { backgroundColor: i % 2 === 0 ? cardBg : (isDark ? colors.surface : '#F8FAFC'), borderColor },
            ]}
          >
            <View style={styles.labelCol}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{row.label}</Text>
            </View>
            <View style={styles.valueCol}>
              <CellValue value={row.comp} colors={colors} />
            </View>
            <View style={styles.valueCol}>
              <CellValue value={row.tp} colors={colors} />
            </View>
            <View style={styles.valueCol}>
              <CellValue value={row.od} colors={colors} />
            </View>
          </View>
        ))}

        {/* Policy type cards */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('policyDetails')}</Text>
        {policyTypes.map(pt => (
          <View key={pt.id} style={[styles.typeCard, Shadow.sm, { backgroundColor: cardBg, borderColor }]}>
            <View style={[styles.typeHeader, { borderBottomColor: borderColor }]}>
              <View style={[styles.typeIcon, { backgroundColor: pt.color + '15' }]}>
                <Ionicons name={pt.icon} size={24} color={pt.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.typeName, { color: colors.text }]}>{pt.name}</Text>
                <Text style={[styles.typeSub, { color: colors.textSecondary }]}>{pt.subtitle}</Text>
              </View>
            </View>
            <Text style={[styles.typeDesc, { color: colors.textSecondary }]}>{pt.description}</Text>

            <Text style={[styles.miniLabel, { color: colors.text }]}>{t('features')}</Text>
            {pt.features.map((f, i) => (
              <View key={i} style={styles.featureRow}>
                <Ionicons name="checkmark" size={16} color={Colors.success} />
                <Text style={[styles.featureText, { color: colors.textSecondary }]}>{f}</Text>
              </View>
            ))}

            <Text style={[styles.miniLabel, { color: colors.text, marginTop: Spacing.md }]}>{t('exclusions')}</Text>
            {pt.exclusions.map((e, i) => (
              <View key={i} style={styles.featureRow}>
                <Ionicons name="close" size={16} color={Colors.error} />
                <Text style={[styles.featureText, { color: colors.textSecondary }]}>{e}</Text>
              </View>
            ))}
          </View>
        ))}

        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  backBtn: { padding: Spacing.xs },
  headerTitle: { flex: 1, fontSize: FontSize.md, fontFamily: Fonts.bold, color: '#FFF', textAlign: 'center' },
  content: { padding: Spacing.base },
  headerRow: {
    flexDirection: 'row', borderRadius: Radius.md, padding: Spacing.md,
    marginBottom: 2, borderWidth: 1,
  },
  labelCol: { flex: 1.2, justifyContent: 'center' },
  valueCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  colIcon: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  colHeader: { fontSize: FontSize.xs, fontFamily: Fonts.semibold },
  colName: { fontSize: FontSize.xs, fontFamily: Fonts.bold, textAlign: 'center' },
  row: {
    flexDirection: 'row', paddingVertical: Spacing.md, paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
  },
  rowLabel: { fontSize: FontSize.sm, fontFamily: Fonts.medium },
  cellText: { fontSize: FontSize.xs, textAlign: 'center', lineHeight: 16 },
  sectionTitle: { fontSize: FontSize.lg, fontFamily: Fonts.bold, marginTop: Spacing.xl, marginBottom: Spacing.md },
  typeCard: {
    borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1,
  },
  typeHeader: {
    flexDirection: 'row', alignItems: 'center', paddingBottom: Spacing.md,
    marginBottom: Spacing.md, borderBottomWidth: 1,
  },
  typeIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  typeName: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  typeSub: { fontSize: FontSize.sm, marginTop: 2 },
  typeDesc: { fontSize: FontSize.sm, lineHeight: 20, marginBottom: Spacing.md },
  miniLabel: { fontSize: FontSize.sm, fontFamily: Fonts.bold, marginBottom: Spacing.sm },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: 6 },
  featureText: { fontSize: FontSize.sm, flex: 1 },
});
