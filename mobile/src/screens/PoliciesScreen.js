import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { policyTypes } from '../data/mockData';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

export default function PoliciesScreen({ navigation, route }) {
  const { policies } = useAuth();
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [tab, setTab] = useState('my');
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (route.params?.showMyPolicies) {
      setTab('my');
      navigation.setParams({ showMyPolicies: false });
    }
  }, [route.params?.showMyPolicies, navigation]);

  const q = searchQuery.toLowerCase().trim();
  const filteredPolicies = q
    ? policies.filter(p =>
        (p.insurer || '').toLowerCase().includes(q) ||
        (p.policyNumber || '').toLowerCase().includes(q) ||
        (p.vehicleName || '').toLowerCase().includes(q) ||
        (p.type || '').toLowerCase().includes(q)
      )
    : policies;

  const formatDate = (d) => {
    const date = new Date(d);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('insurancePolicies')}</Text>
        <TouchableOpacity style={[styles.searchBtn, { backgroundColor: colors.card }]} onPress={() => { setSearchVisible(!searchVisible); if (searchVisible) setSearchQuery(''); }}>
          <Ionicons name={searchVisible ? 'close' : 'search-outline'} size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      {searchVisible && (
        <View style={[styles.searchBar, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Ionicons name="search-outline" size={18} color={colors.textLight} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search by insurer, policy number, vehicle..."
            placeholderTextColor={colors.textLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textLight} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Tabs */}
      <View style={[styles.tabs, { backgroundColor: colors.card }]}>
        <TouchableOpacity
          style={[styles.tab, tab === 'my' && styles.tabActive]}
          onPress={() => setTab('my')}
        >
          <Text style={[styles.tabText, tab === 'my' && styles.tabTextActive]}>{t('myPolicies')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'explore' && styles.tabActive]}
          onPress={() => setTab('explore')}
        >
          <Text style={[styles.tabText, tab === 'explore' && styles.tabTextActive]}>{t('explore')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {tab === 'my' ? (
          <>
            {filteredPolicies.map(p => (
              <TouchableOpacity
                key={p.id}
                style={[styles.policyCard, Shadow.md, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('PolicyDetail', { policyId: p.id })}
              >
                <View style={styles.policyTop}>
                  <View>
                    <Text style={[styles.insurerName, { color: colors.text }]}>{p.insurer}</Text>
                    <Text style={[styles.policyType, { color: colors.textSecondary }]}>{p.type} Policy</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: p.status === 'active' ? '#ECFDF5' : '#FEF2F2' }]}>
                    <View style={[styles.statusDot, { backgroundColor: p.status === 'active' ? Colors.success : Colors.error }]} />
                    <Text style={[styles.statusText, { color: p.status === 'active' ? Colors.success : Colors.error }]}>
                      {p.status === 'active' ? t('active') : t('expired')}
                    </Text>
                  </View>
                </View>

                <View style={styles.policyMid}>
                  <View style={styles.policyInfoRow}>
                    <Ionicons name="car-outline" size={16} color={colors.textSecondary} />
                    <Text style={[styles.policyInfoText, { color: colors.textSecondary }]}>{p.vehicleName}</Text>
                  </View>
                  <View style={styles.policyInfoRow}>
                    <Ionicons name="document-outline" size={16} color={colors.textSecondary} />
                    <Text style={[styles.policyInfoText, { color: colors.textSecondary }]}>{p.policyNumber}</Text>
                  </View>
                </View>

                <View style={[styles.policyDivider, { backgroundColor: colors.borderLight }]} />

                <View style={styles.policyBottom}>
                  <View>
                    <Text style={[styles.policyLabel, { color: colors.textLight }]}>{t('expires')}</Text>
                    <Text style={[styles.policyValue, { color: colors.text }]}>{formatDate(p.endDate)}</Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[styles.policyLabel, { color: colors.textLight }]}>{t('premium')}</Text>
                    <Text style={[styles.policyValue, { color: colors.text }]}>{p.premium === null ? '—' : `₹${p.premium.toLocaleString()}`}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.policyLabel, { color: colors.textLight }]}>IDV</Text>
                    <Text style={[styles.policyValue, { color: colors.text }]}>{'₹'}{(p.idv / 100000).toFixed(1)}L</Text>
                  </View>
                </View>

                {p.addOns.length > 0 && (
                  <View style={styles.addOnsRow}>
                    {p.addOns.slice(0, 3).map((a, i) => (
                      <View key={i} style={styles.addOnPill}>
                        <Text style={styles.addOnText}>{a}</Text>
                      </View>
                    ))}
                    {p.addOns.length > 3 && (
                      <View style={styles.addOnPill}>
                        <Text style={styles.addOnText}>+{p.addOns.length - 3}</Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </>
        ) : (
          <>
            <TouchableOpacity
              style={[styles.advisorBanner, Shadow.sm, { backgroundColor: isDark ? '#2D2A1A' : '#FFF8E1', borderColor: isDark ? '#4A3F1A' : '#FFF0B3' }]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('PolicyAdvisor')}
            >
              <View style={[styles.advisorIcon, { backgroundColor: isDark ? '#3D3520' : '#FFF0B3' }]}>
                <Ionicons name="bulb-outline" size={24} color="#F59E0B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.advisorTitle, { color: colors.text }]}>{t('notSureWhichPolicy')}</Text>
                <Text style={[styles.advisorDesc, { color: colors.textSecondary }]}>{t('answer4Questions')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={Colors.secondary} />
            </TouchableOpacity>

            <Text style={[styles.exploreSubtitle, { color: colors.textSecondary }]}>{t('chooseRightCoverage')}</Text>
            {policyTypes.map(pt => (
              <TouchableOpacity
                key={pt.id}
                style={[styles.typeCard, Shadow.md, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('PolicyTypeDetail', { typeId: pt.id })}
              >
                <View style={[styles.typeIconWrap, { backgroundColor: pt.color + '15' }]}>
                  <Ionicons name={pt.icon} size={28} color={pt.color} />
                </View>
                <View style={styles.typeContent}>
                  <Text style={[styles.typeName, { color: colors.text }]}>{pt.name}</Text>
                  <Text style={styles.typeSubtitle}>{pt.subtitle}</Text>
                  <Text style={[styles.typeDesc, { color: colors.textSecondary }]} numberOfLines={2}>{pt.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={styles.compareBtn} activeOpacity={0.85} onPress={() => navigation.navigate('ComparePolicies')}>
              <Ionicons name="git-compare-outline" size={20} color={Colors.white} />
              <Text style={styles.compareBtnText}>{t('comparePolicies')}</Text>
            </TouchableOpacity>
          </>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  title: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.text },
  searchBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center', ...Shadow.sm },
  searchBar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: Spacing.base, marginBottom: Spacing.md, paddingHorizontal: Spacing.md, height: 44, borderRadius: Radius.md, borderWidth: 1, gap: 8 },
  searchInput: { flex: 1, fontSize: FontSize.sm, paddingVertical: 0 },
  tabs: { flexDirection: 'row', marginHorizontal: Spacing.base, marginBottom: Spacing.md, backgroundColor: Colors.white, borderRadius: Radius.md, padding: 4, ...Shadow.sm },
  tab: { flex: 1, paddingVertical: Spacing.sm + 2, borderRadius: Radius.sm, alignItems: 'center' },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  tabTextActive: { color: Colors.white },
  content: { paddingHorizontal: Spacing.base },
  policyCard: { backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.borderLight },
  policyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  insurerName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  policyType: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full, gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: FontSize.xs, fontWeight: '600' },
  policyMid: { marginTop: Spacing.md, gap: 6 },
  policyInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  policyInfoText: { fontSize: FontSize.sm, color: Colors.textSecondary },
  policyDivider: { height: 1, backgroundColor: Colors.borderLight, marginVertical: Spacing.md },
  policyBottom: { flexDirection: 'row', justifyContent: 'space-between' },
  policyLabel: { fontSize: FontSize.xs, color: Colors.textLight, marginBottom: 2 },
  policyValue: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text },
  addOnsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: Spacing.md, gap: 6 },
  addOnPill: { backgroundColor: Colors.secondary + '15', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  addOnText: { fontSize: FontSize.xs, color: Colors.secondaryDark, fontWeight: '500' },
  advisorBanner: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF8E1',
    borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg,
    borderWidth: 1, borderColor: '#FFF0B3',
  },
  advisorIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFF0B3', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  advisorTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.text },
  advisorDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  exploreSubtitle: { fontSize: FontSize.base, color: Colors.textSecondary, marginBottom: Spacing.lg },
  typeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.borderLight },
  typeIconWrap: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  typeContent: { flex: 1 },
  typeName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  typeSubtitle: { fontSize: FontSize.xs, color: Colors.secondary, fontWeight: '600', marginTop: 1 },
  typeDesc: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 4, lineHeight: 18 },
  compareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary, paddingVertical: Spacing.md, borderRadius: Radius.md, marginTop: Spacing.md, gap: 8 },
  compareBtnText: { color: Colors.white, fontSize: FontSize.base, fontWeight: '600' },
});
