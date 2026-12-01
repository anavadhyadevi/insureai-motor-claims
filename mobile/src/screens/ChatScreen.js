import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Animated, ScrollView, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, FontSize, Shadow, Fonts } from '../theme/colors';
import { suggestedQuestions } from '../data/mockData';
import { askRAG, ApiError, getPolicySourceUrl } from '../data/apiClient';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';
import { formatAssistantText } from '../data/chatText.mjs';

function TypingIndicator() {
  const dots = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];

  useEffect(() => {
    const animations = dots.map((dot, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 200),
          Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
        ])
      )
    );
    animations.forEach(a => a.start());
    return () => animations.forEach(a => a.stop());
  }, []);

  return (
    <View style={styles.typingRow}>
      <View style={styles.botAvatar}>
        <Ionicons name="sparkles" size={14} color={Colors.white} />
      </View>
      <View style={styles.typingBubble}>
        {dots.map((dot, i) => (
          <Animated.View key={i} style={[styles.typingDot, { opacity: dot, transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }]} />
        ))}
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { t } = useI18n();
  const { isDark, colors } = useTheme();
  const [messages, setMessages] = useState([
    { id: '0', text: "Hello! I'm your InsureAI assistant. Ask me anything about motor insurance - coverage, claims, regulations, or your policy.", sender: 'bot' },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sourceOpenError, setSourceOpenError] = useState('');
  const [expandedSources, setExpandedSources] = useState({});
  const [sourcesWithMore, setSourcesWithMore] = useState({});
  const flatListRef = useRef(null);

  const sendMessage = async (text) => {
    if (!text.trim()) return;
    const userMsg = { id: Date.now().toString(), text: text.trim(), sender: 'user' };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const res = await askRAG(text.trim());
      const botMsg = { id: (Date.now() + 1).toString(), text: res.answer, sources: res.sources || [], sender: 'bot' };
      setMessages(prev => [...prev, botMsg]);
    } catch (error) {
      const message = error instanceof ApiError
        ? error.message
        : "I'm having trouble connecting to the server. Please check that the backend is running and try again.";
      const botMsg = { id: (Date.now() + 1).toString(), text: message, sender: 'bot' };
      setMessages(prev => [...prev, botMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const renderMessage = ({ item }) => {
    const isUser = item.sender === 'user';
    const assistantAnswer = isUser ? { blocks: [], sources: [] } : formatAssistantText(item.text, item.sources || []);
    const answerBlocks = assistantAnswer.blocks;
    const sources = assistantAnswer.sources;
    const openSource = async (source) => {
      try {
        setSourceOpenError('');
        await Linking.openURL(getPolicySourceUrl(source.filename, source.page_start));
      } catch {
        setSourceOpenError('Unable to open this policy PDF. The cited passage is shown below.');
      }
    };
    return (
      <View style={[styles.messageRow, isUser && styles.messageRowUser]}>
        {!isUser && (
          <View style={styles.botAvatar}>
            <Ionicons name="sparkles" size={14} color={Colors.white} />
          </View>
        )}
        <View style={[styles.messageBubble, isUser ? styles.userBubble : [styles.botBubble, { backgroundColor: colors.card }]]}>
          {isUser ? <Text style={[styles.messageText, styles.userMessageText]}>{item.text}</Text> : <>
            {answerBlocks.map((block, index) => (
              <View key={`answer-${index}`} style={[block.type === 'bullet' ? styles.answerBulletRow : styles.answerParagraph, index === answerBlocks.length - 1 && !sources.length && styles.answerLastBlock]}>
                {block.type === 'bullet' && <Text style={[styles.messageText, { color: colors.text }]}>•</Text>}
                <Text style={[styles.messageText, { color: colors.text }, block.type === 'bullet' && styles.answerBulletText]}>
                  {block.segments.map((segment, segmentIndex) => segment.citation
                    ? <Text key={segmentIndex} style={styles.sourceMarker}>{segment.text}</Text>
                    : <Text key={segmentIndex}>{segment.text}</Text>)}
                </Text>
              </View>
            ))}
            {sources.length > 0 && <View style={[styles.sourcesBlock, { borderTopColor: colors.borderLight }]}>
              <Text style={[styles.sourcesTitle, { color: colors.textSecondary }]}>Sources</Text>
              {sources.map((source, index) => {
                const sourceKey = `${item.id}-${source.filename}-${source.page_start}-${index}`;
                const expanded = !!expandedSources[sourceKey];
                const passage = typeof source.passage === 'string' ? source.passage : '';
                const hasMore = passage.length > 150 || !!sourcesWithMore[sourceKey];
                const preview = passage.length > 150 ? `${passage.slice(0, 150).trimEnd()}…` : passage;
                const page = source.page_start === source.page_end
                  ? `p. ${source.page_start}` : `pp. ${source.page_start}–${source.page_end}`;
                const label = `${index + 1}. ${source.insurer} — ${source.filename}, ${page}`;
                return <View key={sourceKey} style={styles.sourceItem}>
                  {source.filename?.toLowerCase().endsWith('.pdf')
                    ? <TouchableOpacity accessibilityRole="link" accessibilityLabel={`Open ${label}`}
                      onPress={() => openSource(source)}>
                      <Text style={[styles.sourceLine, styles.sourceLink, { color: colors.secondary }]}>{label}</Text>
                    </TouchableOpacity>
                    : <Text style={[styles.sourceLine, { color: colors.textSecondary }]}>{label}</Text>}
                  {!!passage && <>
                    <Text style={[styles.sourcePassage, { color: colors.textSecondary }]}
                      numberOfLines={expanded ? undefined : 3}
                      onTextLayout={event => {
                        if (!expanded && !sourcesWithMore[sourceKey] && event.nativeEvent.lines.length >= 3) {
                          setSourcesWithMore(previous => previous[sourceKey] ? previous : { ...previous, [sourceKey]: true });
                        }
                      }}>
                      {expanded ? passage : preview}
                    </Text>
                    {hasMore && <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={expanded ? 'Show less cited passage' : 'Show more cited passage'}
                      onPress={() => setExpandedSources(previous => ({ ...previous, [sourceKey]: !previous[sourceKey] }))}>
                      <Text style={[styles.sourceToggle, { color: colors.secondary }]}>{expanded ? 'Show less' : 'Show more'}</Text>
                    </TouchableOpacity>}
                  </>}
                </View>;
              })}
              {!!sourceOpenError && <Text accessibilityRole="alert" style={[styles.sourceLine, { color: colors.textSecondary }]}>{sourceOpenError}</Text>}
            </View>}
          </>}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.gradient.primary} style={styles.header}>
        <Ionicons name="sparkles" size={22} color={Colors.secondary} />
        <Text style={styles.headerTitle}>{t('aiInsuranceAssistant')}</Text>
        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>AI</Text>
        </View>
      </LinearGradient>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={isTyping ? <TypingIndicator /> : null}
        />

        {messages.length <= 1 && !isTyping && (
          <View style={styles.suggestionsContainer}>
            <Text style={[styles.suggestionsTitle, { color: colors.textSecondary }]}>{t('suggestedQuestionsLabel')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestionsScroll}>
              {suggestedQuestions.slice(0, 6).map((q, i) => (
                <TouchableOpacity key={i} style={[styles.suggestionChip, { backgroundColor: colors.card }]} onPress={() => sendMessage(q)}>
                  <Text style={styles.suggestionText} numberOfLines={2}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.borderLight }]}>
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.text }]}
            placeholder={t('askAboutInsurance')}
            placeholderTextColor={colors.textLight}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => sendMessage(input)}
            returnKeyType="send"
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendButton, !input.trim() && styles.sendButtonDisabled]}
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || isTyping}
          >
            <Ionicons name="send" size={20} color={Colors.white} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md, gap: Spacing.sm,
  },
  headerTitle: { flex: 1, fontSize: FontSize.md, fontFamily: Fonts.bold, color: Colors.white },
  headerBadge: {
    backgroundColor: Colors.secondary, borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm, paddingVertical: 2,
  },
  headerBadgeText: { fontSize: FontSize.xs, fontFamily: Fonts.bold, color: Colors.white },
  messageList: { padding: Spacing.base, paddingBottom: Spacing.sm },
  messageRow: { flexDirection: 'row', marginBottom: Spacing.md, alignItems: 'flex-end', maxWidth: '85%' },
  messageRowUser: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  botAvatar: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm,
  },
  messageBubble: {
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    borderRadius: Radius.lg, maxWidth: '100%',
  },
  userBubble: {
    backgroundColor: Colors.secondary, borderBottomRightRadius: 4,
  },
  botBubble: {
    backgroundColor: Colors.white, borderBottomLeftRadius: 4,
    ...Shadow.sm,
  },
  messageText: { fontSize: FontSize.base, lineHeight: 22, color: Colors.text, fontFamily: Fonts.regular },
  userMessageText: { color: Colors.white },
  answerParagraph: { marginBottom: Spacing.sm },
  answerLastBlock: { marginBottom: 0 },
  answerBulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: Spacing.xs, gap: Spacing.xs },
  answerBulletText: { flex: 1 },
  sourceMarker: { fontSize: FontSize.xs, lineHeight: 16, color: Colors.secondary, fontFamily: Fonts.bold },
  sourcesBlock: { borderTopWidth: 1, marginTop: Spacing.xs, paddingTop: Spacing.sm },
  sourcesTitle: { fontSize: FontSize.xs, fontFamily: Fonts.bold, marginBottom: 2 },
  sourceLine: { fontSize: FontSize.xs, lineHeight: 16, fontFamily: Fonts.regular },
  sourceItem: { marginTop: Spacing.xs },
  sourceLink: { textDecorationLine: 'underline' },
  sourcePassage: { fontSize: FontSize.xs, lineHeight: 17, marginTop: 2, fontFamily: Fonts.regular },
  sourceToggle: { fontSize: FontSize.xs, lineHeight: 17, fontFamily: Fonts.semibold, marginTop: 2 },
  typingRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: Spacing.md },
  typingBubble: {
    flexDirection: 'row', backgroundColor: Colors.white, borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, gap: 4, ...Shadow.sm,
  },
  typingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.textLight },
  suggestionsContainer: { paddingHorizontal: Spacing.base, paddingBottom: Spacing.sm },
  suggestionsTitle: { fontSize: FontSize.sm, fontFamily: Fonts.semibold, color: Colors.textSecondary, marginBottom: Spacing.sm },
  suggestionsScroll: { gap: Spacing.sm, paddingRight: Spacing.base },
  suggestionChip: {
    backgroundColor: Colors.white, borderRadius: Radius.xl, paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm, borderWidth: 1, borderColor: Colors.secondary, maxWidth: 200,
    ...Shadow.sm,
  },
  suggestionText: { fontSize: FontSize.sm, color: Colors.secondary, lineHeight: 18 },
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm, backgroundColor: Colors.white,
    borderTopWidth: 1, borderTopColor: Colors.borderLight, gap: Spacing.sm,
  },
  input: {
    flex: 1, backgroundColor: Colors.background, borderRadius: Radius.xl,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.sm,
    fontSize: FontSize.base, color: Colors.text, maxHeight: 100, minHeight: 40,
    fontFamily: Fonts.regular,
  },
  sendButton: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: Colors.secondary,
    alignItems: 'center', justifyContent: 'center',
  },
  sendButtonDisabled: { backgroundColor: Colors.textLight },
});
