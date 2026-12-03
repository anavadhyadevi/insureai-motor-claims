import React, { useCallback, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, Alert, BackHandler,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Location from 'expo-location';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { createClaim, submitClaim, uploadDocument, uploadPhoto } from '../data/apiClient';
import { useAuth } from '../data/authStore';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import DateTimePicker from '@react-native-community/datetimepicker';
import { validateDates } from '../utils/dateValidation.mjs';

const MAKES = ['Maruti Suzuki', 'Hyundai', 'Tata', 'Honda', 'Toyota', 'Ford', 'Mahindra', 'Kia', 'BMW', 'Mercedes'];
const VEHICLE_CATEGORIES = ['Hatchback', 'Sedan', 'SUV', 'MUV'];
const BASE_POLICIES = ['Comprehensive', 'Third-Party Only', 'Standalone OD'];
const ACCIDENT_AREAS = ['Urban', 'Rural'];
const FAULT_OPTIONS = ['Policy Holder', 'Third Party'];
const CLAIM_DOCUMENTS = [
  { type: 'claim_form', label: 'Claim form' },
  { type: 'fir', label: 'FIR' },
  { type: 'rc', label: 'Registration certificate (RC)' },
  { type: 'repair_estimate', label: 'Repair estimate' },
  { type: 'invoice', label: 'Invoice (optional)' },
];

const initialForm = {
  fullName: '',
  email: '',
  phone: '',
  policyNumber: '',
  make: '',
  vehicleCategory: '',
  basePolicy: '',
  accidentDate: '',
  claimedAmount: '',
  accidentArea: '',
  fault: '',
  description: '',
  policeReport: 'No',
  witnessPresent: 'No',
};

function SelectField({ label, value, options, onSelect, colors }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      <TouchableOpacity style={[styles.selectBtn, { backgroundColor: colors.background, borderColor: colors.border }]} onPress={() => setOpen(!open)}>
        <Text style={[styles.selectText, { color: colors.text }, !value && { color: colors.textLight }]}>
          {value || `Select ${label.toLowerCase()}`}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textLight} />
      </TouchableOpacity>
      {open && (
        <View style={[styles.dropdown, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
            {options.map(opt => (
              <TouchableOpacity
                key={opt}
                style={[styles.dropdownItem, opt === value && styles.dropdownItemActive]}
                onPress={() => { onSelect(opt); setOpen(false); }}
              >
                <Text style={[styles.dropdownText, { color: colors.text }, opt === value && styles.dropdownTextActive]}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function FileClaimScreen({ navigation }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { user, policies, claims, refreshNotifications, refreshClaims } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [photos, setPhotos] = useState([]);
  const [documents, setDocuments] = useState({});
  const [selectedPolicyId, setSelectedPolicyId] = useState(null);
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [claimId, setClaimId] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [locationUnavailable, setLocationUnavailable] = useState(false);
  const [location, setLocation] = useState(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateError, setDateError] = useState('');
  const [amountError, setAmountError] = useState('');
  const uploadedAssets = useRef(new Set());
  const claimIdRef = useRef(null);
  const discardPromptOpen = useRef(false);
  const pristineForm = useRef(initialForm);

  const selectedPolicy = policies.find((policy) => policy.policy_id === selectedPolicyId) || policies[0];
  const activeClaim = claims.find((claim) => !['Approved', 'Rejected'].includes(claim.status));

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const localDateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const dateValue = form.accidentDate ? new Date(`${form.accidentDate}T12:00:00`) : new Date();
  const validateIncident = (required = false) => {
    if (required && !form.accidentDate) { setDateError('Choose an incident date.'); return false; }
    const message = validateDates({ incidentDate: form.accidentDate, validFrom: selectedPolicy?.valid_from || selectedPolicy?.startDate, validTo: selectedPolicy?.valid_to || selectedPolicy?.endDate, today: localDateString(new Date()) });
    setDateError(message);
    return !message;
  };
  const validateClaimedAmount = () => {
    const amount = Number(form.claimedAmount.trim());
    if (!form.claimedAmount.trim() || !Number.isFinite(amount) || amount <= 0) {
      setAmountError('Enter a claimed amount greater than 0.');
      return false;
    }
    setAmountError('');
    return true;
  };

  const hasEnteredData = Object.keys(initialForm).some((field) => form[field] !== pristineForm.current[field])
    || selectedPolicyId !== null
    || photos.length > 0
    || Object.keys(documents).length > 0
    || location !== null;

  const handleBack = useCallback(() => {
    if (step > 1) {
      setStep((current) => current - 1);
      return;
    }
    if (!hasEnteredData) {
      navigation.goBack();
      return;
    }
    if (discardPromptOpen.current) return;
    discardPromptOpen.current = true;
    Alert.alert('Discard this claim?', 'Your entered information will be lost.', [
      { text: 'Keep editing', style: 'cancel', onPress: () => { discardPromptOpen.current = false; } },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
    ], { onDismiss: () => { discardPromptOpen.current = false; } });
  }, [hasEnteredData, navigation, step]);

  useFocusEffect(useCallback(() => {
    if (submitted) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack, submitted]));

  const pickPhotos = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow gallery access to upload photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets) {
      setPhotos(prev => [...prev, ...result.assets]);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow camera access to take photos.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets?.[0]) {
      setPhotos(prev => [...prev, result.assets[0]]);
    }
  };

  const pickDocument = async (docType) => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (!result.canceled && result.assets?.[0]) {
      setDocuments((current) => ({ ...current, [docType]: result.assets[0] }));
    }
  };

  const getCoordinates = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationUnavailable(true);
        const unavailable = { latitude: null, longitude: null };
        setLocation(unavailable);
        return unavailable;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLocationUnavailable(false);
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setLocation(coords);
      return coords;
    } catch {
      setLocationUnavailable(true);
      const unavailable = { latitude: null, longitude: null };
      setLocation(unavailable);
      return unavailable;
    }
  };

  const handleSubmit = async () => {
    if (!selectedPolicy) {
      Alert.alert('Add or select a policy', 'A policy owned by your account is required to file a claim.');
      return;
    }
    if (!validateIncident(true)) return;
    if (!validateClaimedAmount()) return;
    if (!form.description.trim()) {
      Alert.alert('Add incident details', 'Describe what happened before submitting the claim.');
      return;
    }
    let currentClaimId = claimIdRef.current || claimId;
    setSubmitting(true);
    try {
      if (!currentClaimId) {
        const coords = await getCoordinates();
        const created = await createClaim({
          policy_id: selectedPolicy.policy_id,
          incident_date: form.accidentDate,
          incident_description: form.description.trim(),
          incident_latitude: coords.latitude,
          incident_longitude: coords.longitude,
          claimed_amount: Number(form.claimedAmount.trim()),
        });
        currentClaimId = created.claim_id;
        claimIdRef.current = currentClaimId;
        setClaimId(currentClaimId);
      }
      for (const photo of photos) {
        const key = `photo:${photo.uri}`;
        if (!uploadedAssets.current.has(key)) {
          await uploadPhoto(currentClaimId, photo);
          uploadedAssets.current.add(key);
        }
      }
      for (const [docType, asset] of Object.entries(documents)) {
        const key = `${docType}:${asset.uri}`;
        if (!uploadedAssets.current.has(key)) {
          await uploadDocument(currentClaimId, docType, asset);
          uploadedAssets.current.add(key);
        }
      }
      const result = await submitClaim(currentClaimId);
      setRecommendation(result);
      await refreshClaims();
      await refreshNotifications();
      setSubmitted(true);
    } catch (error) {
      if (error.status === 409) {
        const actions = activeClaim
          ? [{ text: 'View claim', onPress: () => navigation.navigate('ClaimDetails', { claimId: activeClaim.claim_id }) },
            { text: 'My claims', onPress: () => navigation.navigate('MyClaims') }]
          : [{ text: 'My claims', onPress: () => navigation.navigate('MyClaims') }];
        Alert.alert('Continue your active claim', error.message, actions);
        return;
      }
      const idMessage = currentClaimId ? ` Claim ${currentClaimId} was created; retry to continue its uploads.` : '';
      Alert.alert('Claim not fully submitted', `${error.message || 'Please try again.'}${idMessage}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.successContainer}>
          <View style={styles.successIconWrap}>
            <Ionicons name="checkmark-circle" size={72} color={Colors.success} />
          </View>
          <Text style={[styles.successTitle, { color: colors.text }]}>{t('claimSubmitted')}</Text>
          {claimId && <Text style={styles.claimIdText}>Claim ID: {claimId}</Text>}
          <Text style={[styles.successSubtitle, { color: colors.textSecondary }]}>
            {t('claimRecorded')}
          </Text>
          {locationUnavailable && (
            <Text style={[styles.successNote, { color: colors.textLight }]}>Location was unavailable, so this claim was filed without GPS coordinates.</Text>
          )}
          {recommendation && (
            <Text style={[styles.successSubtitle, { color: colors.textSecondary }]}>
              {recommendation.reasoning}
            </Text>
          )}
          <Text style={[styles.successNote, { color: colors.textLight }]}>
            {t('reviewNote')}
          </Text>
          <TouchableOpacity
            style={styles.successBtn}
            onPress={() => { const nextForm = { ...initialForm, fullName: user?.name || '', email: user?.email || '' }; pristineForm.current = nextForm; setSubmitted(false); setForm(nextForm); setPhotos([]); setDocuments({}); setStep(1); setRecommendation(null); setClaimId(null); claimIdRef.current = null; setLocation(null); setLocationUnavailable(false); setSelectedPolicyId(null); uploadedAssets.current.clear(); }}
          >
            <Text style={styles.successBtnText}>{t('fileAnotherClaim')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.goBackBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.goBackText}>{t('goBack')}</Text>
          </TouchableOpacity>
          {claimId && (
            <TouchableOpacity style={styles.goBackBtn} onPress={() => navigation.navigate('ClaimDetails', { claimId })}>
              <Text style={styles.goBackText}>View this claim</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (activeClaim) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.successContainer}>
          <View style={styles.successIconWrap}>
            <Ionicons name="documents-outline" size={64} color={Colors.secondary} />
          </View>
          <Text style={[styles.successTitle, { color: colors.text }]}>Continue your active claim</Text>
          <Text style={[styles.successSubtitle, { color: colors.textSecondary }]}>
            Claim #{activeClaim.claim_id} is {activeClaim.status}. Open it to see updates and continue if documents were requested.
          </Text>
          <TouchableOpacity style={styles.submitBtn} onPress={() => navigation.navigate('ClaimDetails', { claimId: activeClaim.claim_id })}>
            <Text style={styles.submitBtnText}>Continue claim #{activeClaim.claim_id}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('MyClaims')} style={{ marginTop: Spacing.md }}>
            <Text style={[styles.photoBtnLabel, { color: colors.textSecondary }]}>View My Claims</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: Spacing.md }}>
            <Text style={[styles.photoBtnLabel, { color: colors.textSecondary }]}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('fileClaimTitle')}</Text>
        <View style={{ width: 32 }} />
      </LinearGradient>

      {/* Step indicator */}
      <View style={[styles.stepBar, { backgroundColor: colors.card, borderBottomColor: colors.borderLight }]}>
        {[t('personalInfo'), t('accidentDetails'), t('photosAndSubmit')].map((label, i) => (
          <TouchableOpacity key={label} style={styles.stepItem} onPress={() => { if (i + 1 < step) setStep(i + 1); }} disabled={i + 1 >= step} activeOpacity={0.7}>
            <View style={[styles.stepDot, { backgroundColor: colors.borderLight }, i + 1 <= step && styles.stepDotActive]}>
              {i + 1 < step ? (
                <Ionicons name="checkmark" size={12} color={Colors.white} />
              ) : (
                <Text style={[styles.stepNum, i + 1 <= step && styles.stepNumActive]}>{i + 1}</Text>
              )}
            </View>
            <Text style={[styles.stepLabel, i + 1 <= step && styles.stepLabelActive]}>{label}</Text>
            {i < 2 && <View style={[styles.stepLine, i + 1 < step && styles.stepLineActive]} />}
          </TouchableOpacity>
        ))}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {step === 1 && (
            <View style={[styles.formCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.formTitle, { color: colors.text }]}>{t('personalInformation')}</Text>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>{t('fullNameLabel')}</Text>
                <TextInput style={[styles.textInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} placeholder="Enter your full name" placeholderTextColor={colors.textLight} value={form.fullName} onChangeText={v => set('fullName', v)} />
              </View>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>{t('emailAddress')}</Text>
                <TextInput style={[styles.textInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} placeholder="you@example.com" placeholderTextColor={colors.textLight} value={form.email} onChangeText={v => set('email', v)} keyboardType="email-address" autoCapitalize="none" />
              </View>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Phone</Text>
                <TextInput style={[styles.textInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} placeholder="+91 XXXXX XXXXX" placeholderTextColor={colors.textLight} value={form.phone} onChangeText={v => set('phone', v)} keyboardType="phone-pad" />
              </View>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>{t('policyNumberLabel')}</Text>
                {policies.length ? (
                  <SelectField label="Your policy" value={selectedPolicy?.policy_number || ''}
                    options={policies.map((policy) => policy.policy_number)}
                    onSelect={(number) => setSelectedPolicyId(policies.find((policy) => policy.policy_number === number)?.policy_id)} colors={colors} />
                ) : (
                  <TouchableOpacity style={[styles.textInput, { backgroundColor: colors.background, borderColor: colors.border, justifyContent: 'center' }]} onPress={() => navigation.navigate('AddPolicy')}>
                    <Text style={[styles.selectText, { color: colors.secondary }]}>Add your policy</Text>
                  </TouchableOpacity>
                )}
              </View>
              {!!dateError && <Text style={[styles.dateError, { color: '#c62828' }]}>{dateError}</Text>}
              <TouchableOpacity style={styles.nextBtn} onPress={() => { if (validateIncident()) setStep(2); }}>
                <Text style={styles.nextBtnText}>Next</Text>
                <Ionicons name="arrow-forward" size={18} color={Colors.white} />
              </TouchableOpacity>
            </View>
          )}

          {step === 2 && (
            <View style={[styles.formCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.formTitle, { color: colors.text }]}>{t('accidentDetails')}</Text>
              <SelectField label={t('vehicleMake')} value={form.make} options={MAKES} onSelect={v => set('make', v)} colors={colors} />
              <SelectField label={t('vehicleCategory')} value={form.vehicleCategory} options={VEHICLE_CATEGORIES} onSelect={v => set('vehicleCategory', v)} colors={colors} />
              <SelectField label={t('policyType')} value={form.basePolicy} options={BASE_POLICIES} onSelect={v => set('basePolicy', v)} colors={colors} />
              <SelectField label={t('accidentArea')} value={form.accidentArea} options={ACCIDENT_AREAS} onSelect={v => set('accidentArea', v)} colors={colors} />
              <SelectField label={t('fault')} value={form.fault} options={FAULT_OPTIONS} onSelect={v => set('fault', v)} colors={colors} />
              <SelectField label={t('policeReportFiled')} value={form.policeReport} options={['Yes', 'No']} onSelect={v => set('policeReport', v)} colors={colors} />
              <SelectField label={t('witnessPresent')} value={form.witnessPresent} options={['Yes', 'No']} onSelect={v => set('witnessPresent', v)} colors={colors} />
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Incident date</Text>
                <TouchableOpacity style={[styles.textInput, styles.dateRow, { backgroundColor: colors.background, borderColor: colors.border }]} onPress={() => setDatePickerOpen((open) => !open)}>
                  <Text style={{ color: form.accidentDate ? colors.text : colors.textLight }}>{form.accidentDate || 'Select date'}</Text>
                  <Ionicons name="calendar-outline" size={18} color={colors.textLight} />
                </TouchableOpacity>
                {datePickerOpen && <DateTimePicker value={dateValue} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} maximumDate={new Date()} onChange={(event, selected) => {
                  if (Platform.OS === 'android') setDatePickerOpen(false);
                  if (selected) { set('accidentDate', localDateString(selected)); setDateError(''); }
                }} />}
                {Platform.OS === 'ios' && datePickerOpen && <TouchableOpacity onPress={() => setDatePickerOpen(false)}><Text style={{ color: colors.secondary }}>Done</Text></TouchableOpacity>}
                {!!dateError && <Text style={[styles.dateError, { color: '#c62828' }]}>{dateError}</Text>}
              </View>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Claimed amount (₹)</Text>
                <TextInput
                  style={[styles.textInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                  placeholder="Enter amount"
                  placeholderTextColor={colors.textLight}
                  value={form.claimedAmount}
                  onChangeText={value => { set('claimedAmount', value); setAmountError(''); }}
                  keyboardType="decimal-pad"
                />
                {!!amountError && <Text style={[styles.dateError, { color: '#c62828' }]}>{amountError}</Text>}
              </View>
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>{t('description')}</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                  placeholder="Describe what happened..."
                  placeholderTextColor={colors.textLight}
                  value={form.description}
                  onChangeText={v => set('description', v)}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>
              <View style={styles.btnRow}>
                <TouchableOpacity style={[styles.backStepBtn, { borderColor: colors.border }]} onPress={() => setStep(1)}>
                  <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
                  <Text style={[styles.backStepText, { color: colors.textSecondary }]}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.nextBtn} onPress={() => { if (validateIncident(true) && validateClaimedAmount()) setStep(3); }}>
                  <Text style={styles.nextBtnText}>Next</Text>
                  <Ionicons name="arrow-forward" size={18} color={Colors.white} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={[styles.formCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.formTitle, { color: colors.text }]}>{t('uploadPhotos')}</Text>

              <View style={styles.photoActions}>
                <TouchableOpacity style={styles.photoBtn} onPress={takePhoto}>
                  <LinearGradient colors={Colors.gradient.primary} style={styles.photoBtnGradient}>
                    <Ionicons name="camera" size={24} color={Colors.white} />
                  </LinearGradient>
                  <Text style={[styles.photoBtnLabel, { color: colors.text }]}>{t('camera')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoBtn} onPress={pickPhotos}>
                  <LinearGradient colors={Colors.gradient.secondary} style={styles.photoBtnGradient}>
                    <Ionicons name="images" size={24} color={Colors.white} />
                  </LinearGradient>
                  <Text style={[styles.photoBtnLabel, { color: colors.text }]}>{t('gallery')}</Text>
                </TouchableOpacity>
              </View>

              {photos.length > 0 && (
                <View style={styles.photoList}>
                  {photos.map((p, i) => (
                    <View key={i} style={styles.photoChip}>
                      <Ionicons name="image" size={14} color={Colors.secondary} />
                      <Text style={styles.photoChipText} numberOfLines={1}>Photo {i + 1}</Text>
                      <TouchableOpacity onPress={() => setPhotos(photos.filter((_, j) => j !== i))}>
                        <Ionicons name="close-circle" size={16} color={Colors.textLight} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <Text style={[styles.formTitle, { color: colors.text }]}>Claim documents</Text>
              {CLAIM_DOCUMENTS.map(({ type, label }) => (
                <TouchableOpacity key={type} style={[styles.documentButton, { backgroundColor: colors.background, borderColor: colors.border }]} onPress={() => pickDocument(type)}>
                  <Ionicons name={documents[type] ? 'checkmark-circle' : 'document-attach-outline'} size={18} color={documents[type] ? Colors.success : Colors.secondary} />
                  <Text style={[styles.documentButtonText, { color: colors.text }]}>{documents[type]?.name || `Select ${label}`}</Text>
                </TouchableOpacity>
              ))}

              {/* Summary */}
              <View style={[styles.summaryCard, { backgroundColor: colors.background }]}>
                <Text style={[styles.summaryTitle, { color: colors.text }]}>{t('claimSummary')}</Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('name')}</Text>
                  <Text style={styles.summaryValue}>{form.fullName || '-'}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('policy')}</Text>
                  <Text style={styles.summaryValue}>{selectedPolicy?.policy_number || '-'}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('vehicle')}</Text>
                  <Text style={styles.summaryValue}>{form.make} {form.vehicleCategory}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('area')}</Text>
                  <Text style={styles.summaryValue}>{form.accidentArea || '-'}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('fault')}</Text>
                  <Text style={styles.summaryValue}>{form.fault || '-'}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{t('photos')}</Text>
                  <Text style={styles.summaryValue}>{photos.length} {t('uploaded')}</Text>
                </View>
              </View>

              <View style={styles.btnRow}>
                <TouchableOpacity style={[styles.backStepBtn, { borderColor: colors.border }]} onPress={() => setStep(2)}>
                  <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
                  <Text style={[styles.backStepText, { color: colors.textSecondary }]}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.submitBtn, submitting && { opacity: 0.7 }]} onPress={handleSubmit} disabled={submitting}>
                  <Text style={styles.submitBtnText}>{submitting ? t('submitting') : t('submitClaim')}</Text>
                  <Ionicons name={submitting ? 'hourglass' : 'checkmark-circle'} size={18} color={Colors.white} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  backBtn: { padding: Spacing.xs },
  headerTitle: { flex: 1, fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white, textAlign: 'center' },
  stepBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: Spacing.xl, paddingVertical: Spacing.base,
    backgroundColor: Colors.white, borderBottomWidth: 1, borderBottomColor: Colors.borderLight,
  },
  stepItem: { flexDirection: 'row', alignItems: 'center' },
  stepDot: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.borderLight,
    alignItems: 'center', justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: Colors.secondary },
  stepNum: { fontSize: FontSize.xs, fontFamily: Fonts.bold, color: Colors.textLight },
  stepNumActive: { color: Colors.white },
  stepLabel: { fontSize: FontSize.xs, color: Colors.textLight, marginLeft: 4, fontFamily: Fonts.medium },
  stepLabelActive: { color: Colors.secondary, fontFamily: Fonts.semibold },
  stepLine: {
    width: 20, height: 2, backgroundColor: Colors.borderLight, marginHorizontal: 4,
  },
  stepLineActive: { backgroundColor: Colors.secondary },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  formCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.lg,
    ...Shadow.sm,
  },
  formTitle: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.lg },
  fieldWrap: { marginBottom: Spacing.base, zIndex: 1 },
  fieldLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text, marginBottom: Spacing.sm },
  textInput: {
    backgroundColor: Colors.background, borderRadius: Radius.md, borderWidth: 1,
    borderColor: Colors.border, paddingHorizontal: Spacing.md, paddingVertical: Spacing.md,
    fontSize: FontSize.base, color: Colors.text,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateError: { fontSize: FontSize.sm, marginTop: Spacing.xs },
  textArea: { minHeight: 90, paddingTop: Spacing.md },
  selectBtn: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.background, borderRadius: Radius.md, borderWidth: 1,
    borderColor: Colors.border, paddingHorizontal: Spacing.md, paddingVertical: Spacing.md,
  },
  selectText: { fontSize: FontSize.base, color: Colors.text },
  placeholder: { color: Colors.textLight },
  dropdown: {
    backgroundColor: Colors.white, borderRadius: Radius.md, borderWidth: 1,
    borderColor: Colors.border, marginTop: 4, overflow: 'hidden', ...Shadow.md,
  },
  dropdownItem: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.md },
  dropdownItemActive: { backgroundColor: Colors.secondary + '15' },
  dropdownText: { fontSize: FontSize.base, color: Colors.text },
  dropdownTextActive: { color: Colors.secondaryDark, fontFamily: Fonts.semibold },
  btnRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.lg },
  nextBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.secondary, borderRadius: Radius.md,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl, gap: Spacing.sm,
    flex: 1, marginLeft: Spacing.sm,
  },
  nextBtnText: { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.white },
  backStepBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg, gap: Spacing.xs,
  },
  backStepText: { fontSize: FontSize.base, color: Colors.textSecondary, fontFamily: Fonts.medium },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.success, borderRadius: Radius.md,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl, gap: Spacing.sm,
    flex: 1, marginLeft: Spacing.sm,
  },
  submitBtnText: { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.white },
  photoActions: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.lg },
  photoBtn: { flex: 1, alignItems: 'center' },
  photoBtnGradient: {
    width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  photoBtnLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  photoList: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.lg },
  photoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.secondary + '15', paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm, borderRadius: Radius.full,
  },
  photoChipText: { fontSize: FontSize.sm, color: Colors.secondaryDark, fontFamily: Fonts.medium, maxWidth: 80 },
  documentButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginBottom: Spacing.sm },
  documentButtonText: { flex: 1, fontSize: FontSize.sm },
  summaryCard: {
    backgroundColor: Colors.background, borderRadius: Radius.md, padding: Spacing.base,
    marginBottom: Spacing.md,
  },
  summaryTitle: { fontSize: FontSize.sm, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.md },
  summaryRow: {
    flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.sm,
  },
  summaryLabel: { fontSize: FontSize.sm, color: Colors.textSecondary },
  summaryValue: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  successContainer: {
    flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xxl,
  },
  successIconWrap: { marginBottom: Spacing.lg },
  successTitle: { fontSize: FontSize.xl, fontFamily: Fonts.bold, color: Colors.text, marginBottom: Spacing.sm },
  successSubtitle: { fontSize: FontSize.base, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.sm },
  successNote: { fontSize: FontSize.sm, color: Colors.textLight, textAlign: 'center', marginBottom: Spacing.xl },
  successBtn: {
    backgroundColor: Colors.secondary, borderRadius: Radius.md,
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.xxl, marginBottom: Spacing.md,
  },
  successBtnText: { fontSize: FontSize.base, fontFamily: Fonts.bold, color: Colors.white },
  goBackBtn: { paddingVertical: Spacing.sm },
  goBackText: { fontSize: FontSize.base, color: Colors.textSecondary },
  claimIdText: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.secondary, marginBottom: Spacing.sm },
  fraudCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg, padding: Spacing.base,
    borderWidth: 1, marginBottom: Spacing.md, width: '100%', ...Shadow.sm,
  },
  fraudHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  fraudTitle: { fontSize: FontSize.base, fontFamily: Fonts.bold },
  fraudFactors: { marginTop: Spacing.xs },
  fraudFactor: { fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: 4, lineHeight: 18 },
});
