import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, StatusBar, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

const manufacturers = [
  'Maruti Suzuki', 'Hyundai', 'Tata Motors', 'Mahindra', 'Kia',
  'Toyota', 'Honda', 'MG Motor', 'Skoda', 'Volkswagen',
];

const fuelTypes = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'];

function InputField({ icon, label, value, onChangeText, placeholder, keyboardType, colors }) {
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
          autoCapitalize="characters"
        />
      </View>
    </View>
  );
}

function PickerField({ icon, label, value, placeholder, options, show, setShow, onSelect, colors }) {
  return (
    <View style={styles.inputGroup}>
      <Text style={[styles.inputLabel, { color: colors.text }]}>{label}</Text>
      <TouchableOpacity style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => setShow(!show)}>
        <Ionicons name={icon} size={20} color={colors.textLight} style={styles.inputIcon} />
        <Text style={[styles.input, { color: value ? colors.text : colors.textLight }]}>
          {value || placeholder}
        </Text>
        <Ionicons name={show ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textLight} />
      </TouchableOpacity>
      {show && (
        <View style={[styles.dropdown, Shadow.md, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
            {options.map((opt, i) => (
              <TouchableOpacity
                key={i}
                style={[styles.dropdownItem, i < options.length - 1 && [styles.dropdownBorder, { borderBottomColor: colors.border }]]}
                onPress={() => { onSelect(opt); setShow(false); }}
              >
                <Text style={[styles.dropdownText, { color: colors.text }, opt === value && { color: Colors.secondary, fontFamily: Fonts.semibold }]}>
                  {opt}
                </Text>
                {opt === value && <Ionicons name="checkmark" size={18} color={Colors.secondary} />}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function RegisterVehicleScreen({ navigation, route }) {
  const { isDark, colors } = useTheme();
  const { addVehicle } = useAuth();
  const { t } = useI18n();
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [color, setColor] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [nickname, setNickname] = useState('');
  const [showMfr, setShowMfr] = useState(false);
  const [showFuel, setShowFuel] = useState(false);

  const isFromOnboarding = route.params?.fromOnboarding;

  const canSubmit = manufacturer && model && year && regNumber && fuelType;

  const handleSubmit = () => {
    const vehicleId = addVehicle({
      nickname: nickname || `My ${model}`,
      manufacturer,
      model,
      year: parseInt(year, 10),
      regNumber: regNumber.toUpperCase(),
      color: color || 'Not specified',
      fuelType,
    });
    navigation.replace('ChoosePolicy', { vehicleId, fromOnboarding: isFromOnboarding });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={isDark ? colors.background : '#1B3A5C'} />

      <LinearGradient colors={isDark ? colors.gradient.primary : ['#1B3A5C', '#2A5A8C']} style={styles.headerBg}>
        {!isFromOnboarding && (
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={Colors.white} />
          </TouchableOpacity>
        )}
        <View style={styles.headerIcon}>
          <Ionicons name="car-sport" size={36} color={Colors.secondary} />
        </View>
        <Text style={styles.headerTitle}>{t('registerYourVehicle')}</Text>
        <Text style={styles.headerSubtitle}>{t('addYourCarDetails')}</Text>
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
          <PickerField
            icon="business-outline"
            label={`${t('manufacturer')} *`}
            value={manufacturer}
            placeholder="Select manufacturer"
            options={manufacturers}
            show={showMfr}
            setShow={setShowMfr}
            onSelect={setManufacturer}
            colors={colors}
          />

          <InputField
            icon="car-outline"
            label={`${t('model')} *`}
            value={model}
            onChangeText={setModel}
            placeholder="e.g. Swift VXi, Creta SX(O)"
            colors={colors}
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <InputField
                icon="calendar-outline"
                label={`${t('yearLabel')} *`}
                value={year}
                onChangeText={(v) => setYear(v.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="2024"
                keyboardType="number-pad"
                colors={colors}
              />
            </View>
            <View style={{ width: Spacing.md }} />
            <View style={{ flex: 1 }}>
              <InputField
                icon="color-palette-outline"
                label={t('color')}
                value={color}
                onChangeText={setColor}
                placeholder="e.g. White"
                colors={colors}
              />
            </View>
          </View>

          <InputField
            icon="card-outline"
            label={`${t('registrationNumber')} *`}
            value={regNumber}
            onChangeText={setRegNumber}
            placeholder="KA-01-AB-1234"
            colors={colors}
          />

          <PickerField
            icon="speedometer-outline"
            label={`${t('fuelType')} *`}
            value={fuelType}
            placeholder="Select fuel type"
            options={fuelTypes}
            show={showFuel}
            setShow={setShowFuel}
            onSelect={setFuelType}
            colors={colors}
          />

          <InputField
            icon="heart-outline"
            label={t('nickname')}
            value={nickname}
            onChangeText={setNickname}
            placeholder="e.g. My Swift, Family Car"
            colors={colors}
          />

          <TouchableOpacity
            style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleSubmit}
            disabled={!canSubmit}
          >
            <Text style={styles.submitBtnText}>{t('continueText')}</Text>
            <Ionicons name="arrow-forward" size={20} color={Colors.white} />
          </TouchableOpacity>

          {isFromOnboarding && (
            <TouchableOpacity
              style={styles.skipBtn}
              onPress={() => navigation.replace('Main')}
            >
              <Text style={[styles.skipText, { color: colors.textSecondary }]}>Skip for now</Text>
            </TouchableOpacity>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  headerBg: {
    paddingTop: 50, paddingBottom: 28, paddingHorizontal: Spacing.xl,
    borderBottomLeftRadius: Radius.xxl, borderBottomRightRadius: Radius.xxl,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md,
  },
  headerIcon: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(59,130,246,0.15)',
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.md,
  },
  headerTitle: { fontSize: FontSize.xxl, fontFamily: Fonts.extrabold, color: Colors.white },
  headerSubtitle: { fontSize: FontSize.base, color: 'rgba(255,255,255,0.6)', marginTop: Spacing.xs },
  formArea: { flex: 1 },
  formContent: { padding: Spacing.xl, paddingTop: Spacing.lg },
  inputGroup: { marginBottom: Spacing.base, zIndex: 1 },
  inputLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text, marginBottom: Spacing.sm },
  inputContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.white, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    paddingHorizontal: Spacing.md, height: 52, ...Shadow.sm,
  },
  inputIcon: { marginRight: Spacing.sm },
  input: { flex: 1, fontSize: FontSize.base, color: Colors.text },
  row: { flexDirection: 'row' },
  dropdown: {
    backgroundColor: Colors.white, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.md,
  },
  dropdownBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  dropdownText: { fontSize: FontSize.base, color: Colors.text },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.secondary, borderRadius: Radius.xl,
    paddingVertical: Spacing.base, gap: Spacing.sm, marginTop: Spacing.lg,
  },
  submitBtnDisabled: { opacity: 0.5 },
  submitBtnText: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white },
  skipBtn: { alignItems: 'center', paddingVertical: Spacing.base },
  skipText: { fontSize: FontSize.base, color: Colors.textSecondary, fontFamily: Fonts.semibold },
});
