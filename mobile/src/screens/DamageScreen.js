import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const tips = [
  { icon: 'sunny', text: 'Good lighting - daylight works best' },
  { icon: 'layers', text: 'Multiple angles of the damage' },
  { icon: 'search', text: 'Close-up shots of scratches and dents' },
  { icon: 'resize', text: 'Include the full panel for context' },
];

export default function DamageScreen({ navigation }) {
  const { t } = useI18n();
  const { isDark, colors } = useTheme();
  const [imageUri, setImageUri] = useState(null);

  const pickImage = async (useCamera) => {
    const permissionMethod = useCamera
      ? ImagePicker.requestCameraPermissionsAsync
      : ImagePicker.requestMediaLibraryPermissionsAsync;

    const { status } = await permissionMethod();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', `Please allow ${useCamera ? 'camera' : 'gallery'} access to continue.`);
      return;
    }

    const launchMethod = useCamera
      ? ImagePicker.launchCameraAsync
      : ImagePicker.launchImageLibraryAsync;

    const result = await launchMethod({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]) {
      setImageUri(result.assets[0].uri);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <Ionicons name="car-sport" size={22} color={Colors.secondary} />
        <Text style={styles.headerTitle}>{t('checkDamage')}</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!imageUri ? (
          <>
            <View style={styles.heroSection}>
              <View style={styles.heroIconContainer}>
                <LinearGradient colors={['#E8F5F3', '#D1F0EB']} style={styles.heroIconBg}>
                  <Ionicons name="search" size={40} color={Colors.secondary} />
                  <View style={styles.heroCarIcon}>
                    <Ionicons name="car" size={28} color={Colors.primary} />
                  </View>
                </LinearGradient>
              </View>
              <Text style={[styles.heroTitle, { color: colors.text }]}>{t('checkDamage')}</Text>
              <Text style={[styles.heroDescription, { color: colors.textSecondary }]}>
                {t('takeOrUpload')}
              </Text>
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity style={[styles.actionCard, { backgroundColor: colors.card }]} onPress={() => pickImage(true)} activeOpacity={0.7}>
                <LinearGradient colors={colors.gradient.primary} style={styles.actionIconBg}>
                  <Ionicons name="camera" size={28} color={Colors.white} />
                </LinearGradient>
                <Text style={[styles.actionTitle, { color: colors.text }]}>{t('camera')}</Text>
                <Text style={[styles.actionSubtitle, { color: colors.textSecondary }]}>{t('camera')}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.actionCard, { backgroundColor: colors.card }]} onPress={() => pickImage(false)} activeOpacity={0.7}>
                <LinearGradient colors={['#00BFA6', '#009E8A']} style={styles.actionIconBg}>
                  <Ionicons name="images" size={28} color={Colors.white} />
                </LinearGradient>
                <Text style={[styles.actionTitle, { color: colors.text }]}>{t('gallery')}</Text>
                <Text style={[styles.actionSubtitle, { color: colors.textSecondary }]}>{t('gallery')}</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.tipsCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.tipsTitle, { color: colors.text }]}>{t('tipsForBest')}</Text>
              {tips.map((tip, i) => (
                <View key={i} style={styles.tipRow}>
                  <View style={[styles.tipIcon, { backgroundColor: isDark ? '#1A2E2B' : '#E8F5F3' }]}>
                    <Ionicons name={tip.icon} size={16} color={Colors.secondary} />
                  </View>
                  <Text style={[styles.tipText, { color: colors.textSecondary }]}>{tip.text}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <View style={styles.previewSection}>
            <Text style={[styles.previewTitle, { color: colors.text }]}>Image Preview</Text>
            <View style={styles.imageContainer}>
              <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
            </View>

            <TouchableOpacity
              style={styles.analyzeButton}
              onPress={() => navigation.navigate('DamageResult', { imageUri })}
              activeOpacity={0.8}
            >
              <LinearGradient colors={['#00BFA6', '#009E8A']} style={styles.analyzeGradient}>
                <Ionicons name="analytics" size={22} color={Colors.white} />
                <Text style={styles.analyzeText}>{t('analyzeDamage')}</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity style={styles.retakeButton} onPress={() => setImageUri(null)}>
              <Ionicons name="refresh" size={18} color={colors.textSecondary} />
              <Text style={[styles.retakeText, { color: colors.textSecondary }]}>Choose Different Image</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md, gap: Spacing.sm,
  },
  headerTitle: { flex: 1, fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  heroSection: { alignItems: 'center', marginBottom: Spacing.xl },
  heroIconContainer: { marginBottom: Spacing.lg },
  heroIconBg: {
    width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center',
  },
  heroCarIcon: { position: 'absolute', bottom: 8, right: 8 },
  heroTitle: { fontSize: FontSize.xl, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.sm, textAlign: 'center' },
  heroDescription: { fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: Spacing.lg },
  actionsRow: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.xl },
  actionCard: {
    flex: 1, backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    alignItems: 'center', ...Shadow.md,
  },
  actionIconBg: {
    width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  actionTitle: { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.text, marginBottom: 2 },
  actionSubtitle: { fontSize: FontSize.sm, color: Colors.textSecondary },
  tipsCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg, ...Shadow.sm,
  },
  tipsTitle: { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.md },
  tipRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md, gap: Spacing.md },
  tipIcon: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F5F3',
    alignItems: 'center', justifyContent: 'center',
  },
  tipText: { fontSize: FontSize.base, color: Colors.textSecondary, flex: 1 },
  previewSection: { alignItems: 'center' },
  previewTitle: { fontSize: FontSize.lg, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.base, alignSelf: 'flex-start' },
  imageContainer: {
    width: '100%', borderRadius: Radius.lg, overflow: 'hidden',
    marginBottom: Spacing.xl, ...Shadow.md,
  },
  previewImage: { width: '100%', height: 280 },
  analyzeButton: { width: '100%', borderRadius: Radius.lg, overflow: 'hidden', marginBottom: Spacing.md },
  analyzeGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: Spacing.base, gap: Spacing.sm,
  },
  analyzeText: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white },
  retakeButton: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  retakeText: { fontSize: FontSize.base, color: Colors.textSecondary },
});
