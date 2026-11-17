import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, StatusBar, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts, Shadow } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const ratingLabels = ['Terrible', 'Poor', 'Okay', 'Good', 'Excellent'];

export default function RateAppScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = () => {
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>{t('rateInsureAI')}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.thankYou}>
          <View style={[styles.thankYouIcon, { backgroundColor: Colors.error + '10' }]}>
            <Ionicons name="heart" size={48} color={Colors.error} />
          </View>
          <Text style={[styles.thankYouTitle, { color: colors.text }]}>{t('thankYou')}</Text>
          <Text style={[styles.thankYouMsg, { color: colors.textSecondary }]}>
            {t('feedbackHelps')}
          </Text>
          <TouchableOpacity
            style={styles.doneBtn}
            activeOpacity={0.85}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.doneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Rate InsureAI</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.body}>
        <View style={[styles.ratingCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
          <Text style={[styles.ratingPrompt, { color: colors.text }]}>{t('howWouldYouRate')}</Text>

          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map(star => (
              <TouchableOpacity
                key={star}
                onPress={() => setRating(star)}
                activeOpacity={0.7}
                style={styles.starBtn}
              >
                <Ionicons
                  name={star <= rating ? 'star' : 'star-outline'}
                  size={40}
                  color={star <= rating ? '#F59E0B' : colors.border}
                />
              </TouchableOpacity>
            ))}
          </View>

          {rating > 0 && (
            <View style={styles.ratingLabelWrap}>
              <Text style={styles.ratingLabel}>{ratingLabels[rating - 1]}</Text>
            </View>
          )}
        </View>

        {rating > 0 && (
          <View style={[styles.feedbackCard, Shadow.sm, { backgroundColor: colors.card, borderColor: colors.borderLight }]}>
            <Text style={[styles.feedbackLabel, { color: colors.text }]}>
              {rating >= 4 ? 'What do you like most?' : 'How can we improve?'}
            </Text>
            <TextInput
              style={[styles.feedbackInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.borderLight }]}
              placeholder="Share your thoughts (optional)"
              placeholderTextColor={colors.textLight}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              value={feedback}
              onChangeText={setFeedback}
            />
          </View>
        )}

        {rating > 0 && (
          <TouchableOpacity
            style={styles.submitBtn}
            activeOpacity={0.85}
            onPress={handleSubmit}
          >
            <Text style={styles.submitBtnText}>{t('submitRating')}</Text>
            <Ionicons name="send" size={18} color={Colors.white} />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.text },
  body: { flex: 1, paddingHorizontal: Spacing.base, paddingTop: Spacing.lg },

  ratingCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg,
    padding: Spacing.xl, alignItems: 'center',
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  ratingPrompt: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.text, textAlign: 'center', marginBottom: Spacing.xl },
  starsRow: { flexDirection: 'row', gap: Spacing.md },
  starBtn: { padding: 4 },
  ratingLabelWrap: { marginTop: Spacing.md, backgroundColor: '#F59E0B15', paddingHorizontal: 16, paddingVertical: 6, borderRadius: Radius.full },
  ratingLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: '#D97706' },

  feedbackCard: {
    backgroundColor: Colors.white, borderRadius: Radius.lg,
    padding: Spacing.base, marginTop: Spacing.lg,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  feedbackLabel: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.text, marginBottom: Spacing.sm },
  feedbackInput: {
    fontSize: FontSize.base, fontFamily: Fonts.regular, color: Colors.text,
    backgroundColor: Colors.background, borderRadius: Radius.md,
    padding: Spacing.md, minHeight: 100,
    borderWidth: 1, borderColor: Colors.borderLight,
  },

  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm,
    backgroundColor: Colors.secondary, paddingVertical: Spacing.base,
    borderRadius: Radius.xl, marginTop: Spacing.xl,
  },
  submitBtnText: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.white },

  thankYou: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xxl },
  thankYouIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.error + '10', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg },
  thankYouTitle: { fontSize: FontSize.xl, fontFamily: Fonts.bold, color: Colors.text },
  thankYouMsg: { fontSize: FontSize.base, fontFamily: Fonts.regular, color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.sm, lineHeight: 22 },
  doneBtn: { backgroundColor: Colors.primary, paddingVertical: Spacing.md, paddingHorizontal: Spacing.xxl, borderRadius: Radius.xl, marginTop: Spacing.xl },
  doneBtnText: { fontSize: FontSize.md, fontFamily: Fonts.semibold, color: Colors.white },
});
