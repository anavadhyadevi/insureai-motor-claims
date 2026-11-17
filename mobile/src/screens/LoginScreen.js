import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, StatusBar, KeyboardAvoidingView, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow } from '../theme/colors';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import { mockAccounts } from '../data/mockData';

export default function LoginScreen({ navigation }) {
  const { login, vehicles } = useAuth();
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = () => {
    const account = mockAccounts.find(
      a => a.email.toLowerCase() === email.toLowerCase() && a.password === password
    );
    if (!account) {
      setError('Invalid email or password. Try a quick sign-in below.');
      return;
    }
    loginAndNavigate(account.id);
  };

  const loginAndNavigate = (accountId) => {
    login(accountId);
    const account = mockAccounts.find(a => a.id === accountId);
    if (!account.vehicleIds.length) {
      navigation.replace('RegisterVehicle', { fromOnboarding: true });
    } else {
      navigation.replace('Main');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      <LinearGradient colors={colors.gradient.primary} style={styles.headerBg}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <View style={styles.logoRow}>
            <Ionicons name="shield-checkmark" size={28} color={Colors.secondary} />
            <Text style={styles.logoText}>InsureAI</Text>
          </View>
          <Text style={styles.headerTitle}>{t('welcomeBack')}</Text>
          <Text style={styles.headerSubtitle}>{t('signInToAccount')}</Text>
        </View>
      </LinearGradient>

      <KeyboardAvoidingView
        style={styles.formArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.formContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Quick Sign-In */}
          <Text style={[styles.quickLabel, { color: colors.textSecondary }]}>{t('quickSignIn')}</Text>
          {mockAccounts.map(acc => (
            <TouchableOpacity
              key={acc.id}
              style={[styles.quickCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
              activeOpacity={0.8}
              onPress={() => loginAndNavigate(acc.id)}
            >
              <LinearGradient
                colors={
                  acc.vehicleIds.length === 0 ? ['#059669', '#10B981'] :
                  acc.vehicleIds.length === 1 ? ['#D97706', '#F59E0B'] :
                  ['#1B3A5C', '#2A5A8C']
                }
                style={styles.quickAvatar}
              >
                <Text style={styles.quickAvatarText}>
                  {acc.name.split(' ').map(n => n[0]).join('')}
                </Text>
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={[styles.quickName, { color: colors.text }]}>{acc.name}</Text>
                <Text style={[styles.quickTag, { color: colors.textSecondary }]}>{acc.tag}</Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={28} color={Colors.secondary} />
            </TouchableOpacity>
          ))}

          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.textLight }]}>{t('orSignInManually')}</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: colors.text }]}>{t('emailAddress')}</Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="mail-outline" size={20} color={colors.textLight} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Enter email (e.g. sreya@demo.com)"
                placeholderTextColor={colors.textLight}
                value={email}
                onChangeText={(t) => { setEmail(t); setError(''); }}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: colors.text }]}>{t('password')}</Text>
            <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.textLight} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Enter password (demo123)"
                placeholderTextColor={colors.textLight}
                value={password}
                onChangeText={(t) => { setPassword(t); setError(''); }}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textLight} />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={styles.loginBtn} activeOpacity={0.85} onPress={handleLogin}>
            <Text style={styles.loginBtnText}>{t('signIn')}</Text>
          </TouchableOpacity>

          <View style={styles.registerRow}>
            <Text style={[styles.registerText, { color: colors.textSecondary }]}>{t('noAccount')} </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.registerLink}>{t('register')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  headerBg: {
    paddingTop: 50, paddingBottom: 30, paddingHorizontal: Spacing.xl,
    borderBottomLeftRadius: Radius.xxl, borderBottomRightRadius: Radius.xxl,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.lg,
  },
  headerContent: {},
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  logoText: { fontSize: FontSize.lg, fontWeight: '800', color: Colors.white },
  headerTitle: { fontSize: FontSize.xxl, fontWeight: '800', color: Colors.white },
  headerSubtitle: { fontSize: FontSize.base, color: 'rgba(255,255,255,0.6)', marginTop: Spacing.xs },
  formArea: { flex: 1 },
  formContent: { padding: Spacing.xl, paddingTop: Spacing.lg },

  quickLabel: {
    fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm,
  },
  quickCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white,
    borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  quickAvatar: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md,
  },
  quickAvatarText: { color: Colors.white, fontSize: FontSize.base, fontWeight: '700' },
  quickName: { fontSize: FontSize.base, fontWeight: '600', color: Colors.text },
  quickTag: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 1 },

  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing.lg },
  dividerLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  dividerText: { fontSize: FontSize.sm, color: Colors.textLight, marginHorizontal: Spacing.md },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    backgroundColor: Colors.error + '10', borderRadius: Radius.sm,
    padding: Spacing.md, marginBottom: Spacing.md,
  },
  errorText: { fontSize: FontSize.sm, color: Colors.error, flex: 1 },

  inputGroup: { marginBottom: Spacing.lg },
  inputLabel: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.text, marginBottom: Spacing.sm },
  inputContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.white,
    borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, height: 52, ...Shadow.sm,
  },
  inputIcon: { marginRight: Spacing.sm },
  input: { flex: 1, fontSize: FontSize.base, color: Colors.text },
  eyeBtn: { padding: Spacing.xs },
  loginBtn: {
    backgroundColor: Colors.secondary, borderRadius: Radius.xl,
    paddingVertical: Spacing.base, alignItems: 'center', marginBottom: Spacing.xl,
  },
  loginBtnText: { fontSize: FontSize.md, fontWeight: '700', color: Colors.white },
  registerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingBottom: Spacing.xxl },
  registerText: { fontSize: FontSize.base, color: Colors.textSecondary },
  registerLink: { fontSize: FontSize.base, fontWeight: '700', color: Colors.secondary },
});
