import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { markNotificationRead } from '../data/apiClient';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

export default function NotificationsScreen({ navigation }) {
  const { t } = useI18n();
  const { isDark, colors } = useTheme();
  const { notifications: notifs, refreshNotifications, markNotificationReadLocal } = useAuth();

  React.useEffect(() => {
    refreshNotifications().catch(() => {});
  }, [refreshNotifications]);

  const markAllRead = async () => {
    try {
      await Promise.all(notifs.filter((n) => !n.read).map((n) => markNotificationRead(n.id)));
      notifs.forEach((n) => markNotificationReadLocal(n.id));
    } catch {
      // Keep unread state when the server could not confirm the update.
    }
  };

  const typeConfig = {
    warning: { icon: 'alert-circle', color: Colors.warning, bg: '#FEF3C7' },
    info: { icon: 'information-circle', color: Colors.info, bg: '#DBEAFE' },
    success: { icon: 'checkmark-circle', color: Colors.success, bg: '#D1FAE5' },
  };

  const formatDate = (d) => {
    const date = new Date(d);
    const now = new Date();
    const diff = Math.floor((now - date) / (1000 * 60 * 60 * 24));
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return `${diff} days ago`;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const unreadCount = notifs.filter(n => !n.read).length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.title, { color: colors.text }]}>{t('notificationsTitle')}</Text>
          {unreadCount > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        {unreadCount > 0 ? (
          <TouchableOpacity onPress={markAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>{t('readAll')}</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {notifs.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={64} color={colors.textLight} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>All Clear</Text>
            <Text style={[styles.emptyMsg, { color: colors.textSecondary }]}>{t('noNotifications')}</Text>
          </View>
        ) : (
          notifs.map(n => {
            const config = typeConfig[n.type] || typeConfig.info;
            return (
              <TouchableOpacity
                key={n.id}
                style={[styles.notifCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }, !n.read && styles.notifUnread]}
                activeOpacity={0.85}
                onPress={async () => {
                  if (!n.read) {
                    try {
                      await markNotificationRead(n.id);
                      markNotificationReadLocal(n.id);
                    } catch {
                      // Keep the notification unread until the API confirms it.
                    }
                  }
                  if (n.claim_id) {
                    navigation.navigate('ClaimDetails', { claimId: n.claim_id });
                  }
                }}
              >
                <View style={[styles.iconWrap, { backgroundColor: isDark ? config.color + '20' : config.bg }]}>
                  <Ionicons name={config.icon} size={24} color={config.color} />
                </View>
                <View style={styles.notifContent}>
                  <View style={styles.notifTop}>
                    <Text style={[styles.notifTitle, { color: colors.text }, !n.read && styles.notifTitleUnread]} numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={[styles.notifDate, { color: colors.textLight }]}>{formatDate(n.date)}</Text>
                  </View>
                  <Text style={[styles.notifMsg, { color: colors.textSecondary }]} numberOfLines={2}>{n.message}</Text>
                </View>
                {!n.read && <View style={styles.unreadDot} />}
              </TouchableOpacity>
            );
          })
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: FontSize.md, fontWeight: '700', color: Colors.text },
  countBadge: { backgroundColor: Colors.error, paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.full },
  countText: { color: Colors.white, fontSize: FontSize.xs, fontWeight: '700' },
  markAllBtn: { paddingHorizontal: 8 },
  markAllText: { fontSize: FontSize.sm, color: Colors.secondary, fontWeight: '600' },
  content: { paddingHorizontal: Spacing.base },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text, marginTop: Spacing.lg },
  emptyMsg: { fontSize: FontSize.base, color: Colors.textSecondary, marginTop: Spacing.xs },
  notifCard: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.md, marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.borderLight },
  notifUnread: { borderLeftWidth: 3, borderLeftColor: Colors.secondary },
  iconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  notifContent: { flex: 1 },
  notifTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  notifTitle: { fontSize: FontSize.sm, fontWeight: '500', color: Colors.text, flex: 1, marginRight: 8 },
  notifTitleUnread: { fontWeight: '700' },
  notifDate: { fontSize: FontSize.xs, color: Colors.textLight },
  notifMsg: { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 18 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.secondary, marginLeft: 4, marginTop: 4 },
});
