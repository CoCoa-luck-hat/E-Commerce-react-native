import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { SPRING_FLUID, TIMING_EDITORIAL } from '@/constants/motion';
import { MaxContentWidth, Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Banner } from '@/types/commerce';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface BannerCarouselProps {
  banners: Banner[];
}

function AnimatedBannerSlide({
  banner,
  index,
  cardWidth,
  snapInterval,
  scrollX,
  onPress,
}: {
  banner: Banner;
  index: number;
  cardWidth: number;
  snapInterval: number;
  scrollX: SharedValue<number>;
  onPress: () => void;
}) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const hoverZoom = useSharedValue(1);
  const pressScale = useSharedValue(1);
  const [imgError, setImgError] = useState(false);

  const slideAnimStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * snapInterval, index * snapInterval, (index + 1) * snapInterval];
    const depthScale = reduced
      ? 1
      : interpolate(scrollX.get(), input, [0.94, 1, 0.94], Extrapolation.CLAMP);
    const opacity = reduced
      ? 1
      : interpolate(scrollX.get(), input, [0.76, 1, 0.76], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale: depthScale * pressScale.get() }],
    };
  }, [index, reduced, snapInterval]);

  const parallaxImageStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * snapInterval, index * snapInterval, (index + 1) * snapInterval];
    const tx = reduced
      ? 0
      : interpolate(scrollX.get(), input, [-22, 0, 22], Extrapolation.CLAMP);
    return {
      transform: [{ translateX: tx }, { scale: 1.08 * hoverZoom.get() }],
    };
  }, [index, reduced, snapInterval]);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${banner.badgeText} ${banner.title.replace(/\n/g, ' ')} ${banner.subtitle}`}
      onPress={onPress}
      onPressIn={() => {
        if (!reduced) pressScale.set(withSpring(0.975, SPRING_FLUID));
      }}
      onPressOut={() => {
        if (!reduced) pressScale.set(withSpring(1, SPRING_FLUID));
      }}
      onHoverIn={() => {
        if (!reduced) hoverZoom.set(withTiming(1.045, TIMING_EDITORIAL));
      }}
      onHoverOut={() => {
        if (!reduced) hoverZoom.set(withTiming(1, TIMING_EDITORIAL));
      }}
      style={[
        styles.card,
        WebPointerStyle,
        { width: cardWidth, backgroundColor: colors.imageCanvas },
        slideAnimStyle,
      ]}>
      <Animated.View style={[styles.image, parallaxImageStyle]}>
        {banner.imageUrl && !imgError ? (
          <Image
            source={{ uri: banner.imageUrl }}
            style={styles.image}
            contentFit="cover"
            transition={250}
            onError={() => setImgError(true)}
          />
        ) : (
          <View style={[styles.image, styles.imageFallback, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="image-outline" size={36} color={colors.textMuted} />
          </View>
        )}
      </Animated.View>
      <View style={styles.scrim} />
      <View style={styles.overlayContent}>
        <View style={styles.kickerPill}>
          <Text style={[Typography.micro, styles.kickerText]}>{banner.badgeText}</Text>
        </View>
        <Text style={[Typography.display, styles.title]}>{banner.title}</Text>
        <Text style={[Typography.caption, styles.subtitle]} numberOfLines={2}>
          {banner.subtitle}
        </Text>
        <View style={styles.ctaPill}>
          <Text style={[Typography.captionBold, styles.ctaText]}>ช้อปคอลเลกชันนี้ →</Text>
        </View>
      </View>
    </AnimatedPressable>
  );
}

function AnimatedDot({
  index,
  snapInterval,
  scrollX,
  activeColor,
  inactiveColor,
  onPress,
}: {
  index: number;
  snapInterval: number;
  scrollX: SharedValue<number>;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
}) {
  const dotStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * snapInterval, index * snapInterval, (index + 1) * snapInterval];
    const width = interpolate(scrollX.get(), input, [6, 22, 6], Extrapolation.CLAMP);
    const opacity = interpolate(scrollX.get(), input, [0.45, 1, 0.45], Extrapolation.CLAMP);
    return {
      width,
      opacity,
      backgroundColor: width > 12 ? activeColor : inactiveColor,
    };
  }, [activeColor, inactiveColor, index, snapInterval]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ดูแบนเนอร์ที่ ${index + 1}`}
      onPress={onPress}
      hitSlop={10}
      style={[styles.dotHit, WebPointerStyle]}>
      <Animated.View style={[styles.dot, dotStyle]} />
    </Pressable>
  );
}

export function BannerCarousel({ banners }: BannerCarouselProps) {
  const colors = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const listRef = useRef<Animated.FlatList<Banner>>(null);
  const scrollX = useSharedValue(0);
  const [activeIndex, setActiveIndex] = useState(0);

  const cardWidth = Math.max(240, Math.min(windowWidth, MaxContentWidth) - Spacing.three * 2);
  const snapInterval = cardWidth + Spacing.twoHalf;
  const showArrows = banners.length > 1 && (Platform.OS === 'web' || windowWidth >= 640);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.set(event.contentOffset.x);
    },
  });

  if (!banners.length) return null;

  const scrollToIndex = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(banners.length - 1, nextIdx));
    setActiveIndex(bounded);
    listRef.current?.scrollToOffset({
      offset: bounded * snapInterval,
      animated: true,
    });
  };

  const handlePress = (banner: Banner) => {
    if (banner.targetProductId) {
      router.push(`/product/${banner.targetProductId}`);
      return;
    }
    if (banner.targetCategorySlug) {
      router.push({
        pathname: '/(tabs)/catalog',
        params: { category: banner.targetCategorySlug },
      });
      return;
    }
    router.push('/(tabs)/catalog');
  };

  return (
    <View style={styles.container}>
      <View style={styles.carouselFrame}>
        <Animated.FlatList
          ref={listRef}
          data={banners}
          keyExtractor={(item) => item.id}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={snapInterval}
          decelerationRate="fast"
          contentContainerStyle={styles.listContent}
          onScroll={onScroll}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / snapInterval);
            setActiveIndex(Math.max(0, Math.min(banners.length - 1, idx)));
          }}
          scrollEventThrottle={16}
          renderItem={({ item, index }) => (
            <AnimatedBannerSlide
              banner={item}
              index={index}
              cardWidth={cardWidth}
              snapInterval={snapInterval}
              scrollX={scrollX}
              onPress={() => handlePress(item)}
            />
          )}
        />

        {showArrows ? (
          <>
            {activeIndex > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="แบนเนอร์ก่อนหน้า"
                onPress={() => scrollToIndex(activeIndex - 1)}
                hitSlop={8}
                style={[styles.arrowBtn, styles.arrowLeft, WebPointerStyle]}>
                <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {activeIndex < banners.length - 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="แบนเนอร์ถัดไป"
                onPress={() => scrollToIndex(activeIndex + 1)}
                hitSlop={8}
                style={[styles.arrowBtn, styles.arrowRight, WebPointerStyle]}>
                <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>

      {banners.length > 1 ? (
        <View style={styles.dots}>
          {banners.map((b, i) => (
            <AnimatedDot
              key={b.id}
              index={i}
              snapInterval={snapInterval}
              scrollX={scrollX}
              activeColor={colors.text}
              inactiveColor={colors.borderStrong}
              onPress={() => scrollToIndex(i)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.twoHalf,
  },
  carouselFrame: {
    position: 'relative',
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.twoHalf,
  },
  card: {
    height: 232,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  imageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(18, 18, 17, 0.46)',
  },
  overlayContent: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: Spacing.four,
    gap: 6,
  },
  kickerPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(20, 20, 19, 0.56)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  kickerText: {
    color: '#FFFFFF',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 23,
    lineHeight: 32,
    letterSpacing: 0.2,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.92)',
    maxWidth: 320,
  },
  ctaPill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: '#FAF9F6',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  ctaText: {
    color: '#141413',
  },
  arrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(20, 20, 19, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  arrowLeft: {
    left: Spacing.four,
  },
  arrowRight: {
    right: Spacing.four,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dotHit: {
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  dot: {
    height: 6,
    borderRadius: Radius.pill,
  },
});
