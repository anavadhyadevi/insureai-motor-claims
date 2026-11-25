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
  ['deductible', 'Deductible'], ['valid_from', 'Valid from (YYYY-MM-DD)'],
  ['valid_to', 'Valid to (YYYY-MM-DD)'],
];

export default function AddPolicyScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const { refreshPolicies } = useAuth();
  const [form, setForm] = useState({
    insurer: '', policy_number: '', vehicle_number: '', sum_insured: '',
    deductible: '', valid_from: '', valid_to: '',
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
      await createPolicy({ ...form, sum_insured: sumInsured, deductible });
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
                  keyboardType={key === 'sum_insured' || key === 'deductible' ? 'decimal-pad' : 'default'}
                  autoCapitalize={key.includes('number') ? 'characters' : 'sentences'}
                />}
              </View>
            ))}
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
  saveBtn: { backgroundColor: Colors.secondary, borderRadius: Radius.xl, paddingVertical: Spacing.base, alignItems: 'center', marginTop: Spacing.sm },
  saveText: { color: Colors.white, fontSize: FontSize.md, fontFamily: Fonts.bold },
});
