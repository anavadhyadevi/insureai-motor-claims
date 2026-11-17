import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useI18n, supportedLanguages } from '../data/i18n';
import { useTheme } from '../data/themeStore';

export default function LanguageScreen({ navigation }) {
  const { locale, setLocale, t } = useI18n();
  const { isDark, colors } = useTheme();

  const bg = isDark ? colors.background : Colors.background;
  const cardBg = isDark ? colors.card : Colors.white;
  const borderClr = isDark ? colors.border : Colors.borderLight;
  const textClr = isDark ? colors.text : Colors.text;
  const textLt = isDark ? colors.textLight : Colors.textLight;
  const textSec = isDark ? colors.textSecondary : Colors.textSecondary;
  const secClr = isDark ? colors.secondary : Colors.secondary;

  const handleSelect = (code) => {
    setLocale(code);
    const lang = supportedLanguages.find(l => l.code === code);
    Alert.alert(
      lang.name,
      `Language changed to ${lang.name}. Some screens will update automatically.`,
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={textClr} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: textClr }]}>{t('language')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.infoBanner, Shadow.sm, isDark && { backgroundColor: colors.primary + '15', borderColor: colors.primary + '25' }]}>
          <Ionicons name="information-circle-outline" size={20} color={isDark ? colors.primary : Colors.primary} />
          <Text style={[styles.infoText, { color: textSec }]}>
            Select your preferred language. The app interface will update where translations are available.
          </Text>
        </View>

        <View style={[styles.card, Shadow.sm, { backgroundColor: cardBg, borderColor: borderClr }]}>
          {supportedLanguages.map((lang, i) => {
            const isSelected = locale === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langRow, i < supportedLanguages.length - 1 && { borderBottomWidth: 1, borderBottomColor: borderClr }]}
                activeOpacity={0.7}
                onPress={() => handleSelect(lang.code)}
              >
                <View style={[styles.flagBadge, isSelected && { backgroundColor: secClr + '15' }, !isSelected && { backgroundColor: isDark ? colors.borderLight : Colors.background }]}>
                  <Text style={[styles.flagText, isSelected && { color: secClr }, !isSelected && { color: textSec }]}>
                    {lang.code.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.langInfo}>
                  <Text style={[styles.langName, { color: textClr }, isSelected && { fontFamily: Fonts.semibold, color: isDark ? colors.primary : Colors.primary }]}>
                    {lang.name}
                  </Text>
                  <Text style={[styles.langNative, { color: textLt }]}>{lang.native}</Text>
                </View>
                {isSelected && (
                  <View style={styles.checkWrap}>
                    <Ionicons name="checkmark-circle" size={24} color={secClr} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  content: { paddingHorizontal: Spacing.base },
  infoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    backgroundColor: Colors.primary + '06', borderRadius: Radius.lg,
    padding: Spacing.base, marginBottom: Spacing.lg,
    borderWidth: 1, borderColor: Colors.primary + '15',
  },
  infoText: { flex: 1, fontSize: FontSize.sm, fontFamily: Fonts.regular, lineHeight: 20 },
  card: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1 },
  langRow: { flexDirection: 'row', alignItems: 'center', padding: Spacing.base },
  flagBadge: {
    width: 40, height: 40, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md,
  },
  flagText: { fontSize: FontSize.xs, fontFamily: Fonts.bold },
  langInfo: { flex: 1 },
  langName: { fontSize: FontSize.base, fontFamily: Fonts.medium },
  langNative: { fontSize: FontSize.sm, fontFamily: Fonts.regular, marginTop: 1 },
  checkWrap: { marginLeft: Spacing.sm },
});
