import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

function InputField({ icon, label, value, onChangeText, placeholder, keyboardType, secureTextEntry, showToggle, showPassword, onTogglePassword, colors }) {
  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: colors.text }]}>{label}</Text>
      <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name={icon} size={20} color={colors.textLight} style={styles.inputIcon} />
        <TextInput
          style={[styles.input, { color: colors.text }]}
          placeholder={placeholder}
          placeholderTextColor={colors.textLight}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType || 'default'}
          secureTextEntry={secureTextEntry && !showPassword}
          autoCapitalize={keyboardType === 'email-address' ? 'none' : 'words'}
        />
        {showToggle && (
          <TouchableOpacity onPress={onTogglePassword} style={styles.eyeBtn}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textLight} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function RegisterScreen({ navigation }) {
  const { register: registerAccount } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Check your details', 'Enter your name, a valid email, and a password with at least 8 characters.');
      return;
    }
    const cleanPhone = phone.trim();
    if (cleanPhone && !/^(?:\d{10,15}|\+\d{9,14})$/.test(cleanPhone)) {
      Alert.alert('Check your phone number', 'Use 10 to 15 characters of digits with an optional leading +.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Passwords do not match', 'Re-enter the same password in both password fields.');
      return;
    }
    setSubmitting(true);
    try {
      await registerAccount(fullName, email, password, cleanPhone);
    } catch (error) {
      Alert.alert('Unable to create account', error.message || 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      <LinearGradient colors={colors.gradient.primary} style={styles.headerBg}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('createAccount')}</Text>
        <Text style={styles.headerSubtitle}>{t('joinInsureAI')}</Text>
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
          <InputField
            icon="person-outline"
            label={t('fullNameLabel')}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            colors={colors}
          />
          <InputField
            icon="mail-outline"
            label={t('emailAddress')}
            value={email}
            onChangeText={setEmail}
            placeholder="Enter your email"
            keyboardType="email-address"
            colors={colors}
          />
          <InputField
            icon="call-outline"
            label={t('phone')}
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 98765 43210"
            keyboardType="phone-pad"
            colors={colors}
          />
          <InputField
            icon="lock-closed-outline"
            label={t('password')}
            value={password}
            onChangeText={setPassword}
            placeholder="Create a password"
            secureTextEntry
            showToggle
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword(!showPassword)}
            colors={colors}
          />
          <InputField
            icon="lock-closed-outline"
            label={t('confirmPassword')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm your password"
            secureTextEntry
            showPassword={showPassword}
            colors={colors}
          />

          <TouchableOpacity style={styles.termsRow} onPress={() => setAgreed(!agreed)}>
            <View style={[styles.checkbox, { borderColor: colors.border }, agreed && styles.checkboxActive]}>
              {agreed && <Ionicons name="checkmark" size={14} color={Colors.white} />}
            </View>
            <Text style={[styles.termsText, { color: colors.textSecondary }]}>{t('agreeTerms')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.registerBtn, !agreed && styles.registerBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleRegister}
            disabled={!agreed || submitting}
          >
            <Text style={styles.registerBtnText}>{submitting ? t('loading') : t('createAccount')}</Text>
          </TouchableOpacity>

          <View style={styles.loginRow}>
            <Text style={[styles.loginText, { color: colors.textSecondary }]}>{t('alreadyHaveAccount')} </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={styles.loginLink}>{t('signIn')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBg: {
    paddingTop: 50,
    paddingBottom: 30,
    paddingHorizontal: Spacing.xl,
    borderBottomLeftRadius: Radius.xxl,
    borderBottomRightRadius: Radius.xxl,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  headerTitle: {
    fontSize: FontSize.xxl,
    fontFamily: Fonts.extrabold,
    color: Colors.white,
  },
  headerSubtitle: {
    fontSize: FontSize.base,
    color: 'rgba(255,255,255,0.6)',
    marginTop: Spacing.xs,
  },
  formArea: {
    flex: 1,
  },
  formContent: {
    padding: Spacing.xl,
    paddingTop: Spacing.lg,
  },
  inputGroup: {
    marginBottom: Spacing.base,
  },
  inputLabel: {
    fontSize: FontSize.sm,
    fontFamily: Fonts.semibold,
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    height: 52,
    ...Shadow.sm,
  },
  inputIcon: {
    marginRight: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: FontSize.base,
    color: Colors.text,
  },
  eyeBtn: {
    padding: Spacing.xs,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.secondary,
  },
  termsText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  termsLink: {
    color: Colors.secondary,
    fontFamily: Fonts.semibold,
  },
  registerBtn: {
    backgroundColor: Colors.secondary,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.base,
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  registerBtnDisabled: {
    opacity: 0.5,
  },
  registerBtnText: {
    fontSize: FontSize.md,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: Spacing.xxl,
  },
  loginText: {
    fontSize: FontSize.base,
    color: Colors.textSecondary,
  },
  loginLink: {
    fontSize: FontSize.base,
    fontFamily: Fonts.bold,
    color: Colors.secondary,
  },
});
