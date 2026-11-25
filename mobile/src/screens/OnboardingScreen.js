import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  useWindowDimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, Fonts } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { useI18n } from '../data/i18n';

const MAX_PHONE_WIDTH = 390;

export default function OnboardingScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();

  const slides = [
    {
      id: '1',
      icon: 'chatbubble-ellipses',
      title: t('onboardTitle1'),
      description: t('onboardDesc1'),
      color: Colors.secondary,
    },
    {
      id: '2',
      icon: 'shield-checkmark',
      title: t('onboardTitle2'),
      description: t('onboardDesc2'),
      color: '#1B3A5C',
    },
    {
      id: '3',
      icon: 'document-text',
      title: t('onboardTitle3'),
      description: t('onboardDesc3'),
      color: '#10B981',
    },
  ];
  const flatListRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const slideWidth = Platform.OS === 'web' ? Math.min(windowWidth, MAX_PHONE_WIDTH) : windowWidth;

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveIndex(viewableItems[0].index);
    }
  }).current;

  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const goNext = () => {
    if (activeIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: activeIndex + 1 });
    } else {
      navigation.navigate('Login');
    }
  };

  const renderSlide = ({ item }) => (
    <View style={[styles.slide, { width: slideWidth }]}>
      <View style={[styles.iconCircle, { backgroundColor: item.color + '12' }]}>
        <View style={[styles.iconInner, { backgroundColor: item.color + '20' }]}>
          <Ionicons name={item.icon} size={44} color={item.color} />
        </View>
      </View>
      <Text style={[styles.slideTitle, { color: colors.text }]}>{item.title}</Text>
      <Text style={[styles.slideDesc, { color: colors.textSecondary }]}>{item.description}</Text>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
          <Text style={[styles.skipText, { color: colors.textSecondary }]}>Skip</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewConfig}
        bounces={false}
        getItemLayout={(_, index) => ({
          length: slideWidth,
          offset: slideWidth * index,
          index,
        })}
      />

      <View style={styles.bottomSection}>
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: colors.border },
                i === activeIndex && styles.dotActive,
              ]}
            />
          ))}
        </View>

        <TouchableOpacity style={styles.nextBtn} activeOpacity={0.85} onPress={goNext}>
          <Text style={styles.nextBtnText}>
            {activeIndex === slides.length - 1 ? t('getStarted') : t('continueText')}
          </Text>
          <Ionicons name="arrow-forward" size={20} color={Colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.xl,
    paddingTop: 48,
    paddingBottom: Spacing.base,
  },
  skipText: {
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xxl,
  },
  iconInner: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slideTitle: {
    fontSize: FontSize.xl,
    fontFamily: Fonts.extrabold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  slideDesc: {
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: Spacing.base,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 40,
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    marginBottom: Spacing.xl,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
    marginHorizontal: 4,
  },
  dotActive: {
    width: 28,
    backgroundColor: Colors.secondary,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.base,
    width: '100%',
    gap: Spacing.sm,
  },
  nextBtnText: {
    fontSize: FontSize.md,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
});
