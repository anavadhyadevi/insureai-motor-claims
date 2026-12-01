import React, { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing, Fonts } from '../theme/colors';
import { createPolicy } from '../data/apiClient';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import DateTimePicker from '@react-native-community/datetimepicker';
import { validateDates } from '../utils/dateValidation.mjs';

const FIELDS = [
  ['insurer', 'Insurer'], ['policy_number', 'Policy number'],
  ['vehicle_number', 'Vehicle number'], ['sum_insured', 'Sum insured'],
  ['vehicle_registration_year', 'Vehicle registration year'],
  ['depreciation_schedule_key', 'Policy depreciation schedule key'],
  ['deductible', 'Deductible'], ['valid_from', 'Valid from (YYYY-MM-DD)'],
  ['valid_to', 'Valid to (YYYY-MM-DD)'],
];

export default function AddPolicyScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const { refreshPolicies } = useAuth();
  const [form, setForm] = useState({
    insurer: '', policy_number: '', vehicle_number: '', sum_insured: '',
    deductible: '', valid_from: '', valid_to: '',
    vehicle_registration_year: '', depreciation_schedule_key: '',
    zero_depreciation: null, voluntary_deductible: null, voluntary_deductible_amount: '',
  });
  const [saving, setSaving] = useState(false);
  const [openDate, setOpenDate] = useState(null);
  const [dateError, setDateError] = useState('');

  const localDateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const parsedDate = (value) => value ? new Date(`${value}T12:00:00`) : new Date();

  const save = async () => {
    if (FIELDS.some(([key]) => !String(form[key]).trim())) {
      Alert.alert('Missing details', 'Complete every policy field to continue.');
      return;
    }
    const dateValidationError = validateDates({ validFrom: form.valid_from, validTo: form.valid_to });
    if (dateValidationError) { setDateError(dateValidationError); return; }
    const sumInsured = Number(form.sum_insured);
    const deductible = Number(form.deductible);
    if (!Number.isFinite(sumInsured) || sumInsured <= 0 || !Number.isFinite(deductible) || deductible < 0) {
      Alert.alert('Check policy amounts', 'Sum insured must be greater than zero and deductible cannot be negative.');
      return;
    }
    setSaving(true);
    try {
      const year = Number(form.vehicle_registration_year);
      if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear()) {
        Alert.alert('Check vehicle year', 'Enter a valid registration year.'); return;
      }
      if (form.zero_depreciation === null || form.voluntary_deductible === null) {
        Alert.alert('Confirm policy details', 'Select yes or no for both add-on details.'); return;
      }
      const voluntaryAmount = form.voluntary_deductible ? Number(form.voluntary_deductible_amount) : 0;
      if (form.voluntary_deductible && (!Number.isFinite(voluntaryAmount) || voluntaryAmount < 0)) {
        Alert.alert('Check voluntary deductible', 'Enter its amount.'); return;
      }
      await createPolicy({ ...form, sum_insured: sumInsured, deductible, vehicle_registration_year: year,
        zero_depreciation: form.zero_depreciation, voluntary_deductible: form.voluntary_deductible,
        voluntary_deductible_amount: voluntaryAmount });
      await refreshPolicies();
      const tabNavigator = navigation.getParent();
      if (tabNavigator) {
        tabNavigator.navigate('Policies', { screen: 'PoliciesMain', params: { showMyPolicies: true } });
      } else {
        navigation.navigate('PoliciesMain');
      }
      Alert.alert('Policy saved');
    } catch (error) {
      Alert.alert('Unable to add policy', error.message || 'Please check the details and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Add your policy</Text>
        <View style={{ width: 40 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.label, { color: colors.text }]}>Policy details are user entered and pending document verification.</Text>
            {FIELDS.map(([key, label]) => (
              <View key={key} style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                {key === 'valid_from' || key === 'valid_to' ? <>
                  <TouchableOpacity
                    style={[styles.input, styles.dateRow, { backgroundColor: colors.background, borderColor: colors.border }]}
                    onPress={() => setOpenDate(openDate === key ? null : key)}
                  >
                    <Text style={{ color: form[key] ? colors.text : colors.textLight }}>{form[key] || 'Select date'}</Text>
                    <Ionicons name="calendar-outline" size={18} color={colors.textLight} />
                  </TouchableOpacity>
                  {openDate === key && <DateTimePicker
                    value={parsedDate(form[key] || (key === 'valid_to' ? form.valid_from : ''))}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={key === 'valid_to' && form.valid_from ? new Date(parsedDate(form.valid_from).getTime() + 86400000) : undefined}
                    onChange={(event, selected) => {
                      if (Platform.OS === 'android') setOpenDate(null);
                      if (selected) {
                        const next = localDateString(selected);
                        setForm((current) => ({ ...current, [key]: next }));
                        setDateError('');
                      }
                    }}
                  />}
                  {Platform.OS === 'ios' && openDate === key && <TouchableOpacity onPress={() => setOpenDate(null)}><Text style={{ color: colors.secondary }}>Done</Text></TouchableOpacity>}
                </> : <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                  value={String(form[key])}
                  onChangeText={(value) => setForm((current) => ({ ...current, [key]: value }))}
                  placeholder={label}
                  placeholderTextColor={colors.textLight}
                  keyboardType={key === 'sum_insured' || key === 'deductible' ? 'decimal-pad' : key === 'vehicle_registration_year' ? 'number-pad' : 'default'}
                  autoCapitalize={key.includes('number') ? 'characters' : 'sentences'}
                />}
              </View>
            ))}
            {['zero_depreciation', 'voluntary_deductible'].map((key) => <View key={key} style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>{key === 'zero_depreciation' ? 'Zero depreciation confirmed?' : 'Voluntary deductible applies?'}</Text>
              <View style={{ flexDirection: 'row', gap: Spacing.sm }}>{[true, false].map((value) => <TouchableOpacity key={String(value)} style={[styles.choice, { borderColor: form[key] === value ? colors.secondary : colors.border }]} onPress={() => setForm(current => ({ ...current, [key]: value }))}><Text style={{ color: colors.text }}>{value ? 'Yes' : 'No'}</Text></TouchableOpacity>)}</View>
            </View>)}
            {form.voluntary_deductible === true && <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Voluntary deductible amount</Text><TextInput style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]} keyboardType="decimal-pad" value={form.voluntary_deductible_amount} onChangeText={value => setForm(current => ({ ...current, voluntary_deductible_amount: value }))} /></View>}
            {!!dateError && <Text style={[styles.error, { color: colors.error || '#c62828' }]}>{dateError}</Text>}
            <TouchableOpacity style={styles.saveBtn} activeOpacity={0.85} onPress={save} disabled={saving}>
              <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save policy'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base },
  field: { marginBottom: Spacing.md },
  label: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, marginBottom: Spacing.xs },
  input: { height: 50, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: FontSize.base },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 0 },
  error: { fontSize: FontSize.sm, marginBottom: Spacing.sm },
  choice: { padding: Spacing.sm, borderWidth: 1, borderRadius: Radius.md },
  saveBtn: { backgroundColor: Colors.secondary, borderRadius: Radius.xl, paddingVertical: Spacing.base, alignItems: 'center', marginTop: Spacing.sm },
  saveText: { color: Colors.white, fontSize: FontSize.md, fontFamily: Fonts.bold },
});
