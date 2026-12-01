import React, { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Radius, Shadow, Spacing } from '../theme/colors';
import { createPolicy } from '../data/apiClient';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';

const FIELDS = [
  ['insurer', 'Insurer'], ['policy_number', 'Policy number'],
  ['vehicle_number', 'Vehicle number'], ['sum_insured', 'Sum insured'],
  ['deductible', 'Deductible'], ['valid_from', 'Valid from (YYYY-MM-DD)'],
  ['valid_to', 'Valid to (YYYY-MM-DD)'],
];

export default function AddPolicyScreen({ navigation, route }) {
  const { colors, isDark } = useTheme();
  const { refreshPolicies, vehicles } = useAuth();
  const prefill = route.params || {};
  const prefillVehicle = prefill.vehicleId ? vehicles.find(v => v.id === prefill.vehicleId) : null;
  const [form, setForm] = useState({
    insurer: prefill.insurer || '',
    policy_number: '',
    vehicle_number: prefillVehicle?.regNumber || '',
    sum_insured: '',
    deductible: '',
    valid_from: '',
    valid_to: '',
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (FIELDS.some(([key]) => !String(form[key]).trim())) {
      Alert.alert('Missing details', 'Complete every policy field to continue.');
      return;
    }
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
          {prefill.plan && (
            <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight, marginBottom: Spacing.md }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}>
                <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
                <Text style={[styles.label, { color: colors.text, marginBottom: 0, marginLeft: 8 }]}>Selected from browser</Text>
              </View>
              <Text style={[{ fontSize: FontSize.sm, color: colors.textSecondary }]}>
                {prefill.insurer} · {prefill.plan}{prefill.totalPremium ? ` · ₹${prefill.totalPremium.toLocaleString('en-IN')}/yr` : ''}
              </Text>
              {prefill.addOns?.length > 0 && (
                <Text style={[{ fontSize: FontSize.sm, color: colors.textSecondary, marginTop: 4 }]}>
                  Add-ons: {prefill.addOns.join(', ')}
                </Text>
              )}
            </View>
          )}
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            {FIELDS.map(([key, label]) => (
              <View key={key} style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                  value={String(form[key])}
                  onChangeText={(value) => setForm((current) => ({ ...current, [key]: value }))}
                  placeholder={label}
                  placeholderTextColor={colors.textLight}
                  keyboardType={key === 'sum_insured' || key === 'deductible' ? 'decimal-pad' : 'default'}
                  autoCapitalize={key.includes('number') ? 'characters' : 'sentences'}
                />
              </View>
            ))}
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
  title: { fontSize: FontSize.md, fontWeight: '700' },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.base },
  field: { marginBottom: Spacing.md },
  label: { fontSize: FontSize.sm, fontWeight: '600', marginBottom: Spacing.xs },
  input: { height: 50, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: FontSize.base },
  saveBtn: { backgroundColor: Colors.secondary, borderRadius: Radius.xl, paddingVertical: Spacing.base, alignItems: 'center', marginTop: Spacing.sm },
  saveText: { color: Colors.white, fontSize: FontSize.md, fontWeight: '700' },
});
