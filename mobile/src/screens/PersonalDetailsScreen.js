import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView,
  StatusBar, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

export default function PersonalDetailsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { user } = useAuth();
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState(user?.address || '');
  const [city, setCity] = useState(user?.city || '');
  const [pincode, setPincode] = useState(user?.pincode || '');

  const handleSave = () => {
    setEditing(false);
    Alert.alert('Saved', 'Your details have been updated.');
  };

  const Field = ({ icon, label, value, onChangeText, editable, keyboardType }) => (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: colors.textLight }]}>{label}</Text>
      <View style={[styles.fieldContainer, editing && editable && [styles.fieldEditable, { backgroundColor: colors.background, borderColor: colors.border }]]}>
        <Ionicons name={icon} size={18} color={colors.textLight} style={{ marginRight: Spacing.sm }} />
        {editing && editable ? (
          <TextInput
            style={[styles.fieldInput, { color: colors.text }]}
            value={value}
            onChangeText={onChangeText}
            keyboardType={keyboardType || 'default'}
          />
        ) : (
          <Text style={[styles.fieldValue, { color: colors.text }]}>{value || 'Not set'}</Text>
        )}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>{t('personalDetails')}</Text>
            <TouchableOpacity onPress={() => editing ? handleSave() : setEditing(true)}>
              <Text style={styles.editText}>{editing ? t('save') : t('edit')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.avatarSection}>
            <LinearGradient colors={Colors.gradient.secondary} style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user?.name || 'U').split(' ').map(n => n[0]).join('')}
              </Text>
            </LinearGradient>
            <Text style={styles.avatarName}>{user?.name}</Text>
            <Text style={styles.avatarSince}>Member since {user?.memberSince}</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('basicInfo')}</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Field icon="person-outline" label="Full Name" value={name} onChangeText={setName} editable />
            <Field icon="mail-outline" label="Email" value={email} onChangeText={setEmail} editable keyboardType="email-address" />
            <Field icon="call-outline" label="Phone" value={phone} onChangeText={setPhone} editable keyboardType="phone-pad" />
          </View>

          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('address')}</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Field icon="location-outline" label="Address" value={address} onChangeText={setAddress} editable />
            <Field icon="business-outline" label="City" value={city} onChangeText={setCity} editable />
            <Field icon="map-outline" label="Pincode" value={pincode} onChangeText={setPincode} editable keyboardType="number-pad" />
          </View>

          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('identity')}</Text>
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Field icon="card-outline" label="PAN" value={user?.pan || 'Not set'} />
            <Field icon="finger-print-outline" label="Aadhaar" value={user?.aadhaar || 'Not set'} />
            <Field icon="car-outline" label="Driving License" value={user?.driving_license || 'Not set'} />
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.white },
  editText: { fontSize: FontSize.base, fontFamily: Fonts.semibold, color: Colors.secondary },
  avatarSection: { alignItems: 'center', marginTop: Spacing.lg },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: Colors.white, fontSize: FontSize.xl, fontFamily: Fonts.bold },
  avatarName: { color: Colors.white, fontSize: FontSize.lg, fontFamily: Fonts.bold, marginTop: Spacing.md },
  avatarSince: { color: 'rgba(255,255,255,0.6)', fontSize: FontSize.sm, fontFamily: Fonts.regular, marginTop: 4 },
  content: { padding: Spacing.xl },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, marginTop: Spacing.md, paddingLeft: 4 },
  card: { backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.base, borderWidth: 1, borderColor: Colors.borderLight },
  fieldGroup: { paddingVertical: Spacing.sm },
  fieldLabel: { fontSize: FontSize.xs, fontFamily: Fonts.medium, color: Colors.textLight, marginBottom: 6 },
  fieldContainer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  fieldEditable: { backgroundColor: Colors.background, borderRadius: Radius.sm, paddingHorizontal: Spacing.sm, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border },
  fieldInput: { flex: 1, fontSize: FontSize.base, fontFamily: Fonts.regular, color: Colors.text },
  fieldValue: { fontSize: FontSize.base, fontFamily: Fonts.medium, color: Colors.text },
});
