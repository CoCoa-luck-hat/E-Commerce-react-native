import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import {
  getStaggerDelay,
  SPRING_FLUID,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  TIMING_EDITORIAL,
  TIMING_FAST,
} from '@/constants/motion';
import {
  getResponsiveColumns,
  Radius,
  Spacing,
  Typography,
  WebNotAllowedStyle,
  WebPointerStyle,
} from '@/constants/theme';
import { useAppTheme, useTheme } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/* -------------------------------------------------------------------------- */
/* 1. ScalePressable — Tactile Spring Press + Smooth Web Hover Lift           */
/* -------------------------------------------------------------------------- */
interface ScalePressableProps extends Omit<PressableProps, 'style'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  pressScale?: number;
  hoverLift?: number;
  hoverScale?: number;
  haptic?: boolean;
}

export function ScalePressable({
  children,
  style,
  pressScale = 0.965,
  hoverLift = -2,
  hoverScale = 1.01,
  haptic = false,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  ...rest
}: ScalePressableProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (disabled) {
      scale.set(1);
      translateY.set(0);
    }
  }, [disabled, scale, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return (
    <AnimatedPressable
      disabled={disabled}
      onPress={(e) => {
        if (haptic && Platform.OS !== 'web') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.(e);
      }}
      onPressIn={(e) => {
        if (!reduced && !disabled) {
          scale.set(withSpring(pressScale, SPRING_SNAPPY));
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduced) {
          scale.set(withSpring(1, SPRING_FLUID));
        }
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        if (!reduced && !disabled) {
          translateY.set(withSpring(hoverLift, SPRING_FLUID));
          scale.set(withSpring(hoverScale, SPRING_FLUID));
        }
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        if (!reduced) {
          translateY.set(withSpring(0, SPRING_FLUID));
          scale.set(withSpring(1, SPRING_FLUID));
        }
        onHoverOut?.(e);
      }}
      style={[disabled ? WebNotAllowedStyle : WebPointerStyle, style, animatedStyle]}
      {...rest}>
      {children}
    </AnimatedPressable>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. WishlistHeartButton — Spring Pop + Expanding Pulse Ring                 */
/* -------------------------------------------------------------------------- */
interface WishlistHeartButtonProps {
  saved: boolean;
  onPress: () => void;
  size?: number;
  productName?: string;
  style?: StyleProp<ViewStyle>;
}

export function WishlistHeartButton({
  saved,
  onPress,
  size = 16,
  productName,
  style,
}: WishlistHeartButtonProps) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const iconScale = useSharedValue(1);
  const ringScale = useSharedValue(0.5);
  const ringOpacity = useSharedValue(0);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.get() }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.get() }],
    opacity: ringOpacity.get(),
  }));

  const handlePress = () => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(
        saved ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium
      );
    }
    if (!reduced) {
      iconScale.set(
        withSequence(
          withSpring(saved ? 0.82 : 1.34, SPRING_SNAPPY),
          withSpring(1, SPRING_FLUID)
        )
      );
      if (!saved) {
        ringScale.set(0.55);
        ringOpacity.set(0.65);
        ringScale.set(withTiming(1.9, { duration: 420 }));
        ringOpacity.set(withTiming(0, { duration: 420 }));
      }
    }
    onPress();
  };

  const label = productName
    ? saved
      ? `นำ ${productName} ออกจากรายการโปรด`
      : `เพิ่ม ${productName} ในรายการโปรด`
    : saved
      ? 'นำออกจากรายการโปรด'
      : 'เพิ่มในรายการโปรด';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: saved }}
      onPress={handlePress}
      hitSlop={8}
      style={[
        styles.heartWrap,
        WebPointerStyle,
        { backgroundColor: colors.surface },
        style,
      ]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.heartRing,
          { borderColor: colors.warmAccent },
          ringStyle,
        ]}
      />
      <Animated.View style={iconStyle}>
        <Ionicons
          name={saved ? 'heart' : 'heart-outline'}
          size={size}
          color={saved ? colors.warmAccent : colors.text}
        />
      </Animated.View>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. RevealSection — Editorial Staggered Fade-Up Entrance                    */
/* -------------------------------------------------------------------------- */
interface RevealSectionProps {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}

export function RevealSection({ children, index = 0, style }: RevealSectionProps) {
  const reduced = useReducedMotion();
  const entering = reduced
    ? undefined
    : FadeInDown.delay(getStaggerDelay(index))
        .duration(340)
        .springify()
        .damping(22)
        .stiffness(180);

  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Shimmer Skeleton Loading (Home + Product Grid)                          */
/* -------------------------------------------------------------------------- */
interface ShimmerBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function ShimmerBox({
  width = '100%',
  height,
  borderRadius = Radius.md,
  style,
}: ShimmerBoxProps) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    if (reduced) {
      cancelAnimation(pulse);
      pulse.set(0.65);
      return;
    }
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 850 }),
          withTiming(0.45, { duration: 850 })
        ),
        -1,
        true
      )
    );
    return () => {
      cancelAnimation(pulse);
    };
  }, [pulse, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: pulse.get(),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.surfaceSubtle,
        },
        style,
        animStyle,
      ]}
    />
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  const { width } = useWindowDimensions();
  const columns = getResponsiveColumns(width);
  const cellWidth = `${100 / columns}%` as `${number}%`;

  return (
    <View style={styles.skelGrid}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={[styles.skelCell, { width: cellWidth }]}>
          <ShimmerBox height={210} borderRadius={Radius.md} />
          <ShimmerBox width="40%" height={10} borderRadius={Radius.pill} />
          <ShimmerBox width="90%" height={14} borderRadius={Radius.xs} />
          <ShimmerBox width="55%" height={16} borderRadius={Radius.xs} />
        </View>
      ))}
    </View>
  );
}

export function HomeSkeleton() {
  return (
    <View style={styles.homeSkel}>
      <View style={styles.padded}>
        <ShimmerBox height={224} borderRadius={Radius.lg} />
      </View>
      <View style={styles.skelCats}>
        {Array.from({ length: 5 }).map((_, idx) => (
          <View key={idx} style={styles.skelCatItem}>
            <ShimmerBox width={68} height={68} borderRadius={Radius.pill} />
            <ShimmerBox width={56} height={11} borderRadius={Radius.xs} />
          </View>
        ))}
      </View>
      <View style={styles.padded}>
        <ProductGridSkeleton count={4} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. FloatingBackToTop — Scroll-Driven Pill                                  */
/* -------------------------------------------------------------------------- */
interface FloatingBackToTopProps {
  scrollY: SharedValue<number>;
  onPress: () => void;
  bottomOffset?: number;
}

export function FloatingBackToTop({
  scrollY,
  onPress,
  bottomOffset = 20,
}: FloatingBackToTopProps) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const hover = useSharedValue(0);

  const containerStyle = useAnimatedStyle(() => {
    const progress = interpolate(scrollY.get(), [320, 460], [0, 1], Extrapolation.CLAMP);
    const lift = reduced ? 0 : interpolate(hover.get(), [0, 1], [0, -3]);
    return {
      opacity: progress,
      transform: [
        { translateY: (reduced ? 0 : interpolate(progress, [0, 1], [24, 0])) + lift },
        { scale: reduced ? 1 : interpolate(progress, [0, 1], [0.85, 1]) },
      ],
      pointerEvents: progress > 0.2 ? 'auto' : 'none',
    };
  }, [reduced]);

  return (
    <Animated.View
      style={[
        styles.backToTopWrap,
        { bottom: bottomOffset },
        containerStyle,
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="กลับขึ้นด้านบน"
        hitSlop={6}
        onPress={() => {
          if (Platform.OS !== 'web') {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
          onPress();
        }}
        onHoverIn={() => {
          if (!reduced) hover.set(withSpring(1, SPRING_FLUID));
        }}
        onHoverOut={() => {
          if (!reduced) hover.set(withSpring(0, SPRING_FLUID));
        }}
        style={[
          styles.backToTopPill,
          WebPointerStyle,
          {
            backgroundColor: colors.accent,
          },
        ]}>
        <Ionicons name="arrow-up" size={16} color={colors.accentText} />
        <Text style={[Typography.micro, { color: colors.accentText }]}>ขึ้นด้านบน</Text>
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. CelebrationBurst — Editorial Checkmark + Minimalist Confetti            */
/* -------------------------------------------------------------------------- */
interface CelebrationBurstProps {
  icon?: keyof typeof Ionicons.glyphMap;
  tint: string;
  softBg: string;
}

const CONFETTI_LIGHT = ['#A34B2A', '#D99B26', '#245E44', '#141413', '#6E8268'];
const CONFETTI_DARK = ['#E28465', '#FBBF24', '#4ADE80', '#F5F4F0', '#93C5FD'];

const CONFETTI_PARTICLES = Array.from({ length: 14 }).map((_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 62 + (i % 3) * 18;
  return {
    id: i,
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist,
    size: i % 2 === 0 ? 8 : 6,
    colorIndex: i % 5,
    delay: (i % 4) * 35,
  };
});

function ConfettiParticle({
  dx,
  dy,
  size,
  color,
  delay,
}: {
  dx: number;
  dy: number;
  size: number;
  color: string;
  delay: number;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    progress.set(withDelay(delay, withTiming(1, { duration: 820 })));
    return () => {
      cancelAnimation(progress);
    };
  }, [delay, progress, reduced]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: interpolate(p, [0, 0.15, 0.72, 1], [0, 1, 0.85, 0]),
      transform: [
        { translateX: interpolate(p, [0, 1], [0, dx]) },
        { translateY: interpolate(p, [0, 1], [0, dy]) },
        { scale: interpolate(p, [0, 0.35, 1], [0.2, 1.15, 0.4]) },
        { rotate: `${interpolate(p, [0, 1], [0, 160])}deg` },
      ],
    };
  });

  if (reduced) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.confettiDot,
        {
          width: size,
          height: size,
          borderRadius: size > 6 ? 2 : Radius.pill,
          backgroundColor: color,
        },
        animStyle,
      ]}
    />
  );
}

export function CelebrationBurst({
  icon = 'checkmark-circle',
  tint,
  softBg,
}: CelebrationBurstProps) {
  const { scheme } = useAppTheme();
  const reduced = useReducedMotion();
  const badgeScale = useSharedValue(reduced ? 1 : 0.4);
  const haloScale = useSharedValue(0.85);
  const haloOpacity = useSharedValue(reduced ? 0 : 0.55);

  useEffect(() => {
    if (reduced) return;
    badgeScale.set(withSpring(1, SPRING_GENTLE));
    haloScale.set(withTiming(1.55, TIMING_EDITORIAL));
    haloOpacity.set(withTiming(0, { duration: 650 }));
    return () => {
      cancelAnimation(badgeScale);
      cancelAnimation(haloScale);
      cancelAnimation(haloOpacity);
    };
  }, [badgeScale, haloOpacity, haloScale, reduced]);

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.get() }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.get() }],
    opacity: haloOpacity.get(),
  }));

  const palette = scheme === 'dark' ? CONFETTI_DARK : CONFETTI_LIGHT;

  return (
    <View style={styles.celebrateWrap}>
      {CONFETTI_PARTICLES.map((p) => (
        <ConfettiParticle
          key={p.id}
          dx={p.dx}
          dy={p.dy}
          size={p.size}
          color={palette[p.colorIndex]}
          delay={p.delay}
        />
      ))}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.celebrateHalo,
          { borderColor: tint },
          haloStyle,
        ]}
      />
      <Animated.View style={[styles.celebrateCircle, { backgroundColor: softBg }, badgeStyle]}>
        <Ionicons name={icon} size={58} color={tint} />
      </Animated.View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AnimatedProgressBar — Smooth Spring Width Transition                    */
/* -------------------------------------------------------------------------- */
export function AnimatedProgressBar({
  progress,
  trackColor,
  fillColor,
  accessibilityLabel,
}: {
  progress: number;
  trackColor: string;
  fillColor: string;
  accessibilityLabel?: string;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress));
  const pct = useSharedValue(clamped);

  useEffect(() => {
    pct.set(reduced ? clamped : withTiming(clamped, TIMING_FAST));
  }, [clamped, pct, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(pct.get() * 100)}%`,
  }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.progressTrack, { backgroundColor: trackColor }]}>
      <Animated.View style={[styles.progressFill, { backgroundColor: fillColor }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  heartWrap: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    position: 'relative',
  },
  heartRing: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  skelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
    rowGap: Spacing.four,
  },
  skelCell: {
    width: '50%',
    paddingHorizontal: 6,
    gap: 8,
  },
  homeSkel: {
    gap: Spacing.four,
  },
  padded: {
    paddingHorizontal: Spacing.three,
  },
  skelCats: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    overflow: 'hidden',
  },
  skelCatItem: {
    alignItems: 'center',
    gap: 6,
  },
  backToTopWrap: {
    position: 'absolute',
    right: Spacing.three,
    zIndex: 40,
  },
  backToTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  celebrateWrap: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrateCircle: {
    width: 104,
    height: 104,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrateHalo: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  confettiDot: {
    position: 'absolute',
  },
  progressTrack: {
    height: 6,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
