import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  FlatList, Dimensions, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const { width } = Dimensions.get('window');
const PHONE_WIDTH = Math.min(width, 430);
const CARD_WIDTH = PHONE_WIDTH - Spacing.base * 2;

export default function HomeScreen({ navigation }) {
  const { user, vehicles, policies, notifications } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const currentUser = user || { name: 'User' };
  const [activeVehicle, setActiveVehicle] = useState(0);
  const vehicle = vehicles[activeVehicle];
  const policy = policies.find(p => p.vehicleId === vehicle?.id);

  const getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return t('goodMorning');
    if (h < 17) return t('goodAfternoon');
    return t('goodEvening');
  };

  const getDaysRemaining = () => {
    if (!policy) return 0;
    const end = new Date(policy.endDate);
    const now = new Date();
    return Math.max(0, Math.ceil((end - now) / (1000 * 60 * 60 * 24)));
  };

  const quickActions = vehicles.length > 0 ? [
    { label: t('helpMeChoose'), icon: 'bulb-outline', color: '#F59E0B', onPress: () => navigation.navigate('PolicyAdvisor') },
    { label: t('aiAssistant'), icon: 'chatbubbles-outline', color: Colors.secondary, onPress: () => navigation.navigate('AI Chat') },
    { label: t('fileAClaim'), icon: 'document-text-outline', color: Colors.accent, onPress: () => navigation.navigate('FileClaimHome') },
    { label: t('claimGuide'), icon: 'list-outline', color: Colors.info, onPress: () => navigation.navigate('Claims') },
    { label: 'My Claims', icon: 'folder-open-outline', color: Colors.success, onPress: () => navigation.navigate('MyClaims') },
  ] : [
    { label: t('registerVehicle'), icon: 'car-outline', color: Colors.success, onPress: () => navigation.navigate('AddVehicle') },
    { label: t('helpMeChoose'), icon: 'bulb-outline', color: '#F59E0B', onPress: () => navigation.navigate('PolicyAdvisor') },
    { label: t('aiAssistant'), icon: 'chatbubbles-outline', color: Colors.secondary, onPress: () => navigation.navigate('AI Chat') },
    { label: t('claimGuide'), icon: 'list-outline', color: Colors.info, onPress: () => navigation.navigate('Claims') },
    { label: 'My Claims', icon: 'folder-open-outline', color: Colors.success, onPress: () => navigation.navigate('MyClaims') },
  ];

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        {/* Header */}
        <LinearGradient colors={colors.gradient.hero} style={styles.header}>
          <SafeAreaView edges={['top']}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.greeting}>{getGreeting()},</Text>
                <Text style={styles.userName}>{currentUser.name.split(' ')[0]}</Text>
              </View>
              <TouchableOpacity
                style={styles.notifBtn}
                onPress={() => navigation.navigate('Notifications')}
              >
                <Ionicons name="notifications-outline" size={24} color={Colors.white} />
                {unreadCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={styles.body}>
          {/* Vehicle Card */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('myVehicle')}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('MyVehicles')}>
              <Text style={styles.seeAll}>{t('seeAll')}</Text>
            </TouchableOpacity>
          </View>

          {vehicles.length === 0 ? (
            <TouchableOpacity
              style={[styles.emptyVehicleCard, Shadow.md]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('AddVehicle')}
            >
              <LinearGradient
                colors={['#1B3A5C', '#2A5A8C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.vehicleGradient}
              >
                <View style={{ alignItems: 'center', paddingVertical: Spacing.lg }}>
                  <Ionicons name="add-circle-outline" size={48} color={Colors.secondaryLight} />
                  <Text style={[styles.vehicleNickname, { marginTop: Spacing.md, textAlign: 'center' }]}>
                    {t('noVehiclesTitle')}
                  </Text>
                  <Text style={[styles.vehicleModel, { textAlign: 'center', marginTop: 4 }]}>
                    {t('noVehiclesDesc')}
                  </Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <FlatList
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={vehicles}
              keyExtractor={v => v.id}
              snapToInterval={CARD_WIDTH + Spacing.md}
              decelerationRate="fast"
              contentContainerStyle={{ paddingHorizontal: Spacing.base }}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_WIDTH + Spacing.md));
                setActiveVehicle(idx);
              }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.vehicleCard, Shadow.md]}
                  activeOpacity={0.9}
                  onPress={() => navigation.navigate('MyVehicles')}
                >
                  <LinearGradient
                    colors={['#1B3A5C', '#2A5A8C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.vehicleGradient}
                  >
                    <View style={styles.vehicleTop}>
                      <View>
                        <Text style={styles.vehicleNickname}>{item.nickname || 'My Vehicle'}</Text>
                        <Text style={styles.vehicleModel}>{item.manufacturer && item.model ? `${item.manufacturer} ${item.model}` : item.regNumber || 'Vehicle'}</Text>
                      </View>
                      <View style={styles.vehicleIconCircle}>
                        <Ionicons name="car-sport" size={28} color={Colors.secondary} />
                      </View>
                    </View>
                    <View style={styles.vehicleBottom}>
                      <View style={styles.vehicleInfo}>
                        <Ionicons name="card-outline" size={14} color={Colors.secondaryLight} />
                        <Text style={styles.vehicleReg}>{item.regNumber}</Text>
                      </View>
                      <View style={styles.vehicleInfo}>
                        <View style={[styles.fuelDot, { backgroundColor: item.fuelType === 'Petrol' ? Colors.success : Colors.info }]} />
                        <Text style={styles.vehicleReg}>{item.fuelType || 'N/A'} | {item.year || '—'}</Text>
                      </View>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            />
          )}

          {vehicles.length > 1 && (
            <View style={styles.dots}>
              {vehicles.map((_, i) => (
                <View key={i} style={[styles.dot, i === activeVehicle && styles.dotActive]} />
              ))}
            </View>
          )}

          {/* Insurance Status */}
          {policy && (
            <TouchableOpacity
              style={[styles.insuranceCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Policies', { screen: 'PolicyDetail', params: { policyId: policy.id } })}
            >
              <View style={styles.insuranceHeader}>
                <View style={styles.statusRow}>
                  <View style={[styles.statusBadge, { backgroundColor: policy.status === 'active' ? '#ECFDF5' : '#FEF2F2' }]}>
                    <View style={[styles.statusDot, { backgroundColor: policy.status === 'active' ? Colors.success : Colors.error }]} />
                    <Text style={[styles.statusText, { color: policy.status === 'active' ? Colors.success : Colors.error }]}>
                      {policy.status === 'active' ? t('active') : t('expired')}
                    </Text>
                  </View>
                  <Text style={[styles.insurerName, { color: colors.textSecondary }]}>{policy.insurer}</Text>
                </View>
              </View>
              <View style={styles.insuranceGrid}>
                <View style={styles.insuranceStat}>
                  <Text style={styles.statValue}>{getDaysRemaining()}</Text>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('daysLeft')}</Text>
                </View>
                <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
                <View style={styles.insuranceStat}>
                  <Text style={styles.statValue}>{policy.ncb === null ? '—' : `${policy.ncb}%`}</Text>
                  <Text style={styles.statLabel}>NCB</Text>
                </View>
                <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
                <View style={styles.insuranceStat}>
                  <Text style={styles.statValue}>{(policy.idv / 100000).toFixed(1)}L</Text>
                  <Text style={styles.statLabel}>IDV</Text>
                </View>
                <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
                <View style={styles.insuranceStat}>
                  <Text style={styles.statValue}>{policy.addOns.length}</Text>
                  <Text style={styles.statLabel}>{t('addOns')}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}

          {/* Quick Actions */}
          <Text style={[styles.sectionTitle, { marginTop: Spacing.xl, marginBottom: Spacing.md, color: colors.text }]}>{t('quickActions')}</Text>
          <View style={styles.actionsGrid}>
            {quickActions.map((a, i) => (
              <TouchableOpacity key={i} style={[styles.actionCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]} onPress={a.onPress} activeOpacity={0.8}>
                <View style={[styles.actionIconWrap, { backgroundColor: a.color + '12' }]}>
                  <Ionicons name={a.icon} size={26} color={a.color} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.text }]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Recent Activity */}
          <View style={[styles.sectionHeader, { marginTop: Spacing.xl }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('recentActivity')}</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
              <Text style={styles.seeAll}>{t('viewAll')}</Text>
            </TouchableOpacity>
          </View>

          {notifications.slice(0, 3).map(n => {
            const typeIcons = { warning: 'alert-circle', info: 'information-circle', success: 'checkmark-circle' };
            const typeColors = { warning: Colors.warning, info: Colors.info, success: Colors.success };
            return (
              <TouchableOpacity key={n.id} style={[styles.activityCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]} activeOpacity={0.85}
                onPress={() => {
                  if (n.claim_id) navigation.navigate('ClaimDetails', { claimId: n.claim_id });
                  else navigation.navigate('Notifications');
                }}>
                <View style={[styles.activityIconWrap, { backgroundColor: (typeColors[n.type] || Colors.info) + '15' }]}>
                  <Ionicons name={typeIcons[n.type] || 'information-circle'} size={20} color={typeColors[n.type] || Colors.info} />
                </View>
                <View style={styles.activityContent}>
                  <Text style={[styles.activityTitle, { color: colors.text }]}>{n.title}</Text>
                  <Text style={[styles.activityMsg, { color: colors.textSecondary }]}>{n.message}</Text>
                </View>
                {!n.read && <View style={styles.unreadDot} />}
              </TouchableOpacity>
            );
          })}

          <View style={{ height: 100 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingBottom: Spacing.xxl, paddingHorizontal: Spacing.base },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingTop: Spacing.md },
  greeting: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.base, fontFamily: Fonts.regular },
  userName: { color: Colors.white, fontSize: FontSize.xxl, fontFamily: Fonts.bold, marginTop: 2 },
  notifBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 4, backgroundColor: Colors.error, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: Colors.white, fontSize: 10, fontFamily: Fonts.bold },
  body: { marginTop: -Spacing.base, paddingTop: Spacing.base },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.base, marginBottom: Spacing.md },
  sectionTitle: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.text, paddingHorizontal: Spacing.base },
  seeAll: { fontSize: FontSize.sm, color: Colors.secondary, fontFamily: Fonts.semibold },
  emptyVehicleCard: { marginHorizontal: Spacing.base, borderRadius: Radius.lg, overflow: 'hidden' },
  vehicleCard: { width: CARD_WIDTH, borderRadius: Radius.lg, overflow: 'hidden', marginRight: Spacing.md },
  vehicleGradient: { padding: Spacing.lg },
  vehicleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  vehicleNickname: { color: Colors.white, fontSize: FontSize.lg, fontFamily: Fonts.bold },
  vehicleModel: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.sm, fontFamily: Fonts.regular, marginTop: 2 },
  vehicleIconCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,191,166,0.12)', alignItems: 'center', justifyContent: 'center' },
  vehicleBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.lg },
  vehicleInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vehicleReg: { color: 'rgba(255,255,255,0.8)', fontSize: FontSize.sm, fontFamily: Fonts.medium },
  fuelDot: { width: 8, height: 8, borderRadius: 4 },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.sm, gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.border },
  dotActive: { width: 20, backgroundColor: Colors.secondary, borderRadius: 3 },
  insuranceCard: { marginHorizontal: Spacing.base, marginTop: Spacing.lg, backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, borderWidth: 1, borderColor: Colors.borderLight },
  insuranceHeader: { marginBottom: Spacing.md },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full, gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: FontSize.xs, fontFamily: Fonts.semibold },
  insurerName: { fontSize: FontSize.sm, color: Colors.textSecondary, fontFamily: Fonts.medium },
  insuranceGrid: { flexDirection: 'row', alignItems: 'center' },
  insuranceStat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: FontSize.lg, fontFamily: Fonts.bold, color: Colors.primary },
  statLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontFamily: Fonts.medium, marginTop: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: Colors.border },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.base, gap: Spacing.md, justifyContent: 'space-between' },
  actionCard: { width: '47%', backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, alignItems: 'center', borderWidth: 1, borderColor: Colors.borderLight },
  actionIconWrap: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  actionLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text, textAlign: 'center', lineHeight: 18 },
  activityCard: { flexDirection: 'row', alignItems: 'flex-start', marginHorizontal: Spacing.base, marginBottom: Spacing.sm, backgroundColor: Colors.white, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.borderLight },
  activityIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md, marginTop: 2 },
  activityContent: { flex: 1 },
  activityTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  activityMsg: { fontSize: FontSize.xs, color: Colors.textSecondary, fontFamily: Fonts.regular, marginTop: 2, lineHeight: 16 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.secondary, marginLeft: Spacing.sm },
});
