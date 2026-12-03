import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal, ScrollView, StatusBar, StyleSheet,
  Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import {
  deleteUserDocument, getUserDocumentImageSource, listUserDocuments, uploadUserDocument,
} from '../data/apiClient';

const documentLabels = [
  { label: 'Driving licence', value: 'driving_licence' },
  { label: 'Vehicle RC', value: 'vehicle_rc' },
  { label: 'Identity document', value: 'identity_document' },
  { label: 'Other', value: 'other' },
];

export default function DocumentsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [pendingAsset, setPendingAsset] = useState(null);

  const loadDocuments = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      setDocuments(await listUserDocuments());
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load your documents.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadDocuments(); }, [loadDocuments]);

  const chooseDocument = async (source) => {
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', `Allow ${source === 'camera' ? 'camera' : 'photo library'} access to upload a document.`);
      return;
    }
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (result.canceled || !result.assets?.[0]) return;
    setPendingAsset(result.assets[0]);
  };

  const uploadSelectedDocument = async (label) => {
    const asset = pendingAsset;
    setPendingAsset(null);
    if (!asset) return;
    try {
      await uploadUserDocument(label, asset);
      await loadDocuments(true);
    } catch (uploadError) {
      Alert.alert('Upload failed', uploadError?.message || 'Unable to upload this document.');
    }
  };

  const promptUpload = () => Alert.alert('Upload document', 'Choose a photo source.', [
    { text: 'Take photo', onPress: () => chooseDocument('camera') },
    { text: 'Choose from library', onPress: () => chooseDocument('library') },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const openDocument = async (document) => {
    try {
      const source = await getUserDocumentImageSource(document.user_document_id);
      setPreview({ source, label: document.label });
    } catch (openError) {
      Alert.alert('Unable to open document', openError?.message || 'Please try again.');
    }
  };

  const confirmDelete = (document) => Alert.alert('Delete document?', `Delete “${document.label}”?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try {
        await deleteUserDocument(document.user_document_id);
        setDocuments((current) => current.filter((item) => item.user_document_id !== document.user_document_id));
      } catch (deleteError) {
        Alert.alert('Unable to delete document', deleteError?.message || 'Please try again.');
      }
    } },
  ]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('documents')}</Text>
        <TouchableOpacity onPress={promptUpload} style={styles.uploadButton} accessibilityLabel="Upload document">
          <Ionicons name="add" size={24} color={Colors.white} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={promptUpload} activeOpacity={0.8} style={[styles.uploadBanner, Shadow.sm, { backgroundColor: isDark ? colors.card : Colors.secondary + '08', borderColor: Colors.secondary + '20' }]}>
          <View style={styles.uploadIcon}><Ionicons name="cloud-upload-outline" size={24} color={Colors.secondary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.uploadTitle, { color: colors.text }]}>{t('keepDocsHandy')}</Text>
            <Text style={[styles.uploadDesc, { color: colors.textSecondary }]}>{t('uploadDocsDesc')}</Text>
          </View>
          <Ionicons name="add-circle-outline" size={23} color={Colors.secondary} />
        </TouchableOpacity>

        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Your documents</Text>
        {loading ? (
          <View style={styles.stateBox}><ActivityIndicator color={Colors.primary} /><Text style={[styles.stateText, { color: colors.textSecondary }]}>Loading documents…</Text></View>
        ) : error ? (
          <View style={[styles.stateBox, styles.errorBox]}>
            <Text style={[styles.errorText, { color: Colors.error }]}>{error}</Text>
            <TouchableOpacity onPress={() => loadDocuments()}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : documents.length === 0 ? (
          <View style={[styles.stateBox, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Ionicons name="document-outline" size={28} color={colors.textLight} />
            <Text style={[styles.stateText, { color: colors.textSecondary }]}>No documents uploaded yet.</Text>
          </View>
        ) : (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            {documents.map((doc, index) => (
              <View key={doc.user_document_id} style={[styles.docRow, index < documents.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}>
                <TouchableOpacity style={styles.docOpen} activeOpacity={0.7} onPress={() => openDocument(doc)}>
                  <View style={styles.docIconWrap}><Ionicons name="document-text-outline" size={20} color={Colors.primary} /></View>
                  <View style={styles.docInfo}>
                    <Text style={[styles.docName, { color: colors.text }]}>{documentLabels.find((item) => item.value === doc.label)?.label || doc.label}</Text>
                    <Text style={[styles.docDate, { color: colors.textLight }]}>{doc.uploaded_at ? new Date(doc.uploaded_at).toLocaleDateString('en-IN') : 'Tap to open'}</Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={colors.textLight} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.deleteButton} onPress={() => confirmDelete(doc)} accessibilityLabel={`Delete ${doc.label}`}>
                  <Ionicons name="trash-outline" size={18} color={Colors.error} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
        {refreshing && <Text style={[styles.refreshText, { color: colors.textLight }]}>Refreshing…</Text>}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={!!preview} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.previewCard, { backgroundColor: colors.card }]}>
            <View style={styles.previewHeader}>
              <Text style={[styles.docName, { color: colors.text }]}>{preview?.label}</Text>
              <TouchableOpacity onPress={() => setPreview(null)}><Ionicons name="close" size={24} color={colors.text} /></TouchableOpacity>
            </View>
            {preview?.source ? <Image source={preview.source} style={styles.previewImage} resizeMode="contain" /> : <Text style={[styles.stateText, { color: colors.textSecondary }]}>Document image unavailable.</Text>}
          </View>
        </View>
      </Modal>
      <Modal visible={!!pendingAsset} transparent animationType="fade" onRequestClose={() => setPendingAsset(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.labelPicker, { backgroundColor: colors.card }]}>
            <Text style={[styles.docName, { color: colors.text }]}>Choose document type</Text>
            {documentLabels.map(({ label, value }) => (
              <TouchableOpacity key={value} style={[styles.labelOption, { borderBottomColor: colors.borderLight }]} onPress={() => uploadSelectedDocument(value)}>
                <Text style={[styles.stateText, { color: colors.text }]}>{label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.labelCancel} onPress={() => setPendingAsset(null)}>
              <Text style={[styles.retryText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.text },
  content: { paddingHorizontal: Spacing.base },
  uploadButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  uploadBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.secondary + '08', borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg, borderWidth: 1, borderColor: Colors.secondary + '20' },
  uploadIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: Colors.secondary + '15', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  uploadTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text },
  uploadDesc: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.sm, marginTop: Spacing.md, paddingLeft: 4 },
  card: { backgroundColor: Colors.white, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight, marginBottom: Spacing.sm },
  docRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.base },
  docOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.base },
  docIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.primary + '08', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.md },
  docInfo: { flex: 1 },
  docName: { fontSize: FontSize.sm, fontFamily: Fonts.medium, color: Colors.text },
  docDate: { fontSize: FontSize.xs, fontFamily: Fonts.regular, color: Colors.textLight, marginTop: 2 },
  deleteButton: { padding: Spacing.base },
  stateBox: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.base, borderRadius: Radius.lg, borderWidth: 1, borderColor: 'transparent' },
  stateText: { fontSize: FontSize.sm, fontFamily: Fonts.regular, textAlign: 'center' },
  errorBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  errorText: { fontSize: FontSize.sm, fontFamily: Fonts.medium, textAlign: 'center' },
  retryText: { color: Colors.primary, fontSize: FontSize.sm, fontFamily: Fonts.semibold, padding: Spacing.sm },
  refreshText: { textAlign: 'center', marginTop: Spacing.sm, fontSize: FontSize.xs },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: Spacing.base },
  previewCard: { borderRadius: Radius.lg, padding: Spacing.base, maxHeight: '85%' },
  previewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  previewImage: { width: '100%', height: 500 },
  labelPicker: { borderRadius: Radius.lg, padding: Spacing.base },
  labelOption: { paddingVertical: Spacing.md, borderBottomWidth: 1 },
  labelCancel: { alignItems: 'center', paddingTop: Spacing.sm },
});
