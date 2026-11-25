import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Image, Modal, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { listUserDocuments, uploadUserDocument, deleteUserDocument, getUserDocumentImageSource } from '../data/apiClient';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const DOCUMENT_LABELS = [
  { key: 'driving_licence', label: 'Driving licence' },
  { key: 'vehicle_rc', label: 'Vehicle RC' },
  { key: 'identity_document', label: 'Identity document' },
  { key: 'other', label: 'Other' },
];

export default function DocumentsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [showLabels, setShowLabels] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setDocuments(await listUserDocuments()); }
    catch (error) { Alert.alert('Unable to load documents', error.message || 'Please try again.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const upload = async (label, source) => {
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', source === 'camera' ? 'Allow camera access to take a document photo.' : 'Allow photo access to select a document image.');
        return;
      }
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (result.canceled || !result.assets?.[0]) return;
      setBusy(true);
      await uploadUserDocument(label, result.assets[0]);
      await refresh();
    } catch (error) {
      Alert.alert('Unable to upload document', error.message || 'Choose a JPEG or PNG image under 20 MB.');
    } finally { setBusy(false); }
  };

  const chooseLabel = (key, label) => {
    setShowLabels(false);
    Alert.alert(label, 'Choose camera or gallery.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Camera', onPress: () => upload(key, 'camera') },
      { text: 'Gallery', onPress: () => upload(key, 'gallery') },
    ]);
  };

  const openDocument = async (document) => {
    try {
      const source = await getUserDocumentImageSource(document.user_document_id);
      setPreview({ ...document, source });
    } catch (error) { Alert.alert('Unable to open document', error.message || 'Please try again.'); }
  };

  const confirmDelete = (document) => Alert.alert('Delete document?', 'This removes the uploaded document from your account.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try { await deleteUserDocument(document.user_document_id); setDocuments((current) => current.filter((item) => item.user_document_id !== document.user_document_id)); setPreview(null); }
      catch (error) { Alert.alert('Unable to delete document', error.message || 'Please try again.'); }
    } },
  ]);

  const labelText = (key) => DOCUMENT_LABELS.find((item) => item.key === key)?.label || 'Document';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}><Ionicons name="arrow-back" size={22} color={colors.text} /></TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>{t('documents')}</Text>
        <TouchableOpacity onPress={() => setShowLabels(true)} disabled={busy} style={styles.addBtn}><Ionicons name="add-circle-outline" size={24} color={Colors.secondary} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.uploadBanner, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Ionicons name="lock-closed-outline" size={22} color={Colors.secondary} />
          <Text style={[styles.uploadDesc, { color: colors.textSecondary }]}>{busy ? 'Uploading securely…' : 'Your documents are private to your account. JPEG and PNG images up to 20 MB.'}</Text>
        </View>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Your documents</Text>
        {loading ? <Text style={[styles.empty, { color: colors.textSecondary }]}>Loading documents…</Text> : documents.length ? (
          <View style={[styles.card, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            {documents.map((document, index) => (
              <View key={document.user_document_id} style={[styles.docRow, index < documents.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderLight }]}>
                <TouchableOpacity style={styles.docOpen} onPress={() => openDocument(document)}>
                  <Ionicons name="document-text-outline" size={21} color={Colors.primary} />
                  <View style={styles.docInfo}>
                    <Text style={[styles.docName, { color: colors.text }]}>{labelText(document.label)}</Text>
                    <Text style={[styles.docDate, { color: colors.textLight }]}>{new Date(document.uploaded_at).toLocaleDateString()}</Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color={colors.textLight} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => confirmDelete(document)} style={styles.deleteBtn} accessibilityLabel={`Delete ${labelText(document.label)}`}>
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : <Text style={[styles.empty, { color: colors.textSecondary }]}>No documents uploaded yet. Tap + to add one.</Text>}
      </ScrollView>
      <Modal visible={!!preview} transparent animationType="fade" onRequestClose={() => setPreview(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.previewCard, { backgroundColor: colors.card }]}>
            <View style={styles.previewHeader}>
              <Text style={[styles.docName, { color: colors.text }]}>{preview ? labelText(preview.label) : ''}</Text>
              <TouchableOpacity onPress={() => setPreview(null)}><Ionicons name="close" size={24} color={colors.text} /></TouchableOpacity>
            </View>
            {preview?.source ? <Image source={preview.source} resizeMode="contain" style={styles.previewImage} /> : null}
            {preview && <TouchableOpacity style={styles.deleteAction} onPress={() => confirmDelete(preview)}><Text style={[styles.deleteText, { color: colors.error }]}>Delete document</Text></TouchableOpacity>}
          </View>
        </View>
      </Modal>
      <Modal visible={showLabels} transparent animationType="fade" onRequestClose={() => setShowLabels(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.labelCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.docName, { color: colors.text, marginBottom: Spacing.sm }]}>Choose document type</Text>
            {DOCUMENT_LABELS.map(({ key, label }) => <TouchableOpacity key={key} style={[styles.labelOption, { borderBottomColor: colors.borderLight }]} onPress={() => chooseLabel(key, label)}>
              <Text style={[styles.docName, { color: colors.text }]}>{label}</Text>
            </TouchableOpacity>)}
            <TouchableOpacity style={styles.labelCancel} onPress={() => setShowLabels(false)}><Text style={[styles.deleteText, { color: colors.textSecondary }]}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  addBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold },
  content: { padding: Spacing.base, paddingBottom: Spacing.xxxl },
  uploadBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.base, marginBottom: Spacing.lg },
  uploadDesc: { flex: 1, fontSize: FontSize.sm, fontFamily: Fonts.regular, lineHeight: 20 },
  sectionTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, textTransform: 'uppercase', marginBottom: Spacing.sm },
  card: { borderWidth: 1, borderRadius: Radius.lg, overflow: 'hidden' },
  docRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.base },
  docOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.base },
  docInfo: { flex: 1 },
  docName: { fontSize: FontSize.sm, fontFamily: Fonts.medium },
  docDate: { fontSize: FontSize.xs, fontFamily: Fonts.regular, marginTop: 2 },
  deleteBtn: { padding: Spacing.base },
  empty: { fontSize: FontSize.sm, fontFamily: Fonts.regular, paddingVertical: Spacing.base },
  modalBackdrop: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: Spacing.base },
  previewCard: { borderRadius: Radius.lg, padding: Spacing.base },
  labelCard: { borderRadius: Radius.lg, padding: Spacing.base },
  labelOption: { paddingVertical: Spacing.md, borderBottomWidth: 1 },
  labelCancel: { alignSelf: 'flex-end', padding: Spacing.sm },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  previewImage: { width: '100%', height: 420 },
  deleteAction: { alignSelf: 'flex-end', padding: Spacing.sm },
  deleteText: { fontSize: FontSize.sm, fontFamily: Fonts.semibold },
});
