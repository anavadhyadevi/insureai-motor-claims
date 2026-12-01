import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

export default function MyVehiclesScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const { vehicles, policies } = useAuth();

  const goAddVehicle = () => {
    navigation.navigate('AddVehicle');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('myVehicles')}</Text>
        <TouchableOpacity style={styles.addBtn} onPress={goAddVehicle}>
          <Ionicons name="add" size={22} color={Colors.secondary} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {vehicles.map(v => {
          const policy = policies.find(p => p.vehicleId === v.id);
          return (
            <View key={v.id} style={[styles.vehicleCard, Shadow.md, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {/* Vehicle Header */}
              <LinearGradient
                colors={['#1B3A5C', '#2A5A8C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardHeader}
              >
                <View style={styles.cardHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.vehicleNickname}>{v.nickname || 'My Vehicle'}</Text>
                    <Text style={styles.vehicleModel}>{v.manufacturer && v.model ? `${v.manufacturer} ${v.model}` : v.regNumber || 'Vehicle'}</Text>
                  </View>
                  <View style={styles.vehicleIcon}>
                    <Ionicons name="car-sport" size={32} color={Colors.secondary} />
                  </View>
                </View>
                <View style={styles.regRow}>
                  <View style={styles.regBadge}>
                    <Text style={styles.regText}>{v.regNumber}</Text>
                  </View>
                </View>
              </LinearGradient>

              {/* Vehicle Details */}
              <View style={styles.cardBody}>
                <View style={styles.detailGrid}>
                  <View style={styles.detailItem}>
                    <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
                    <Text style={[styles.detailLabel, { color: colors.textLight }]}>Year</Text>
                    <Text style={[styles.detailValue, { color: colors.text }]}>{v.year || '—'}</Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Ionicons name="color-palette-outline" size={16} color={colors.textSecondary} />
                    <Text style={[styles.detailLabel, { color: colors.textLight }]}>Color</Text>
                    <Text style={[styles.detailValue, { color: colors.text }]}>{v.color || '—'}</Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Ionicons name="speedometer-outline" size={16} color={colors.textSecondary} />
                    <Text style={[styles.detailLabel, { color: colors.textLight }]}>Fuel</Text>
                    <Text style={[styles.detailValue, { color: colors.text }]}>{v.fuelType || '—'}</Text>
                  </View>
                </View>

                {/* Insurance Link */}
                {policy ? (
                  <TouchableOpacity
                    style={[styles.insuranceRow, { backgroundColor: colors.background }]}
                    activeOpacity={0.7}
                    onPress={() => navigation.navigate('Policies', { screen: 'PolicyDetail', params: { policyId: policy.id } })}
                  >
                    <View style={styles.insuranceLeft}>
                      <View style={[styles.insuranceIcon, { backgroundColor: policy.status === 'active' ? Colors.success + '15' : Colors.error + '15' }]}>
                        <Ionicons
                          name="shield-checkmark"
                          size={20}
                          color={policy.status === 'active' ? Colors.success : Colors.error}
                        />
                      </View>
                      <View>
                        <Text style={[styles.insuranceLabel, { color: colors.text }]}>{policy.insurer}</Text>
                        <Text style={[styles.insuranceSub, { color: colors.textSecondary }]}>{policy.type} | Expires {new Date(policy.endDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={Colors.textLight} />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.insuranceRow, { borderWidth: 1.5, borderColor: Colors.warning + '40', backgroundColor: Colors.warning + '08' }]}
                    activeOpacity={0.7}
                    onPress={() => navigation.navigate('ChoosePolicy', { vehicleId: v.id })}
                  >
                    <View style={styles.insuranceLeft}>
                      <View style={[styles.insuranceIcon, { backgroundColor: Colors.warning + '15' }]}>
                        <Ionicons name="alert-circle" size={20} color={Colors.warning} />
                      </View>
                      <View>
                        <Text style={[styles.insuranceLabel, { color: colors.text }]}>{t('notInsured')}</Text>
                        <Text style={[styles.insuranceSub, { color: colors.textSecondary }]}>{t('getInsured')}</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={Colors.warning} />
                  </TouchableOpacity>
                )}

                {/* Action Buttons */}
                <View style={styles.actionRow}>
                  <TouchableOpacity style={styles.actionBtnOutline} activeOpacity={0.8} onPress={() => navigation.navigate('Documents')}>
                    <Ionicons name="document-outline" size={16} color={Colors.primary} />
                    <Text style={styles.actionTextOutline}>{t('rcBook')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionBtnOutline} activeOpacity={0.8} onPress={() => {
                    Alert.alert(
                      'Edit Vehicle',
                      `${v.nickname}\n${v.manufacturer} ${v.model} (${v.year})\n${v.regNumber}`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Re-register', onPress: () => navigation.navigate('AddVehicle') },
                      ]
                    );
                  }}>
                    <Ionicons name="create-outline" size={16} color={Colors.primary} />
                    <Text style={styles.actionTextOutline}>{t('edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtnFilled}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Damage')}
                  >
                    <Ionicons name="camera-outline" size={16} color={Colors.white} />
                    <Text style={styles.actionTextFilled}>{t('checkDamageBtn')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}

        {/* Add Vehicle CTA */}
        <TouchableOpacity style={[styles.addCard, Shadow.sm, { backgroundColor: colors.card, borderColor: Colors.secondary + '30' }]} activeOpacity={0.8} onPress={goAddVehicle}>
          <View style={styles.addCardIcon}>
            <Ionicons name="add-circle-outline" size={40} color={Colors.secondary} />
          </View>
          <Text style={[styles.addCardTitle, { color: colors.text }]}>{t('addVehicle')}</Text>
          <Text style={[styles.addCardSub, { color: colors.textSecondary }]}>Register your vehicle to explore insurance options</Text>
        </TouchableOpacity>

        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  addBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.secondary + '15', alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: Spacing.base },
  vehicleCard: { borderRadius: Radius.xl, overflow: 'hidden', marginBottom: Spacing.lg, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.borderLight },
  cardHeader: { padding: Spacing.lg },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  vehicleNickname: { color: Colors.white, fontSize: FontSize.xl, fontWeight: '700' },
  vehicleModel: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.base, marginTop: 4 },
  vehicleIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,191,166,0.12)', alignItems: 'center', justifyContent: 'center' },
  regRow: { marginTop: Spacing.md },
  regBadge: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  regText: { color: Colors.white, fontSize: FontSize.sm, fontWeight: '700', letterSpacing: 1 },
  cardBody: { padding: Spacing.lg },
  detailGrid: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: Spacing.lg },
  detailItem: { alignItems: 'center', gap: 4 },
  detailLabel: { fontSize: FontSize.xs, color: Colors.textLight },
  detailValue: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text },
  insuranceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.background, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.md },
  insuranceLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  insuranceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  insuranceLabel: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.text },
  insuranceSub: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 1 },
  actionRow: { flexDirection: 'row', gap: Spacing.sm },
  actionBtnOutline: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.sm + 2, borderRadius: Radius.md, borderWidth: 1.5, borderColor: Colors.primary + '30' },
  actionTextOutline: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.primary },
  actionBtnFilled: { flex: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: Spacing.sm + 2, borderRadius: Radius.md, backgroundColor: Colors.secondary },
  actionTextFilled: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.white },
  addCard: { alignItems: 'center', backgroundColor: Colors.white, borderRadius: Radius.xl, padding: Spacing.xxl, borderWidth: 2, borderColor: Colors.secondary + '30', borderStyle: 'dashed' },
  addCardIcon: { marginBottom: Spacing.sm },
  addCardTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  addCardSub: { fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 4, textAlign: 'center' },
});
