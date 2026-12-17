import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { SPRING_FLUID, SPRING_SNAPPY } from '@/constants/motion';
import {
  Radius,
  Spacing,
  Typography,
  WebNotAllowedStyle,
  WebPointerStyle,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  accessibilityLabel,
  accessibilityHint,
  style,
}: ButtonProps) {
  const colors = useTheme();
  const reduced = useReducedMotion();
  const isDisabled = disabled || loading;

  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (isDisabled) {
      scale.set(1);
      translateY.set(0);
    }
  }, [isDisabled, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  const bgByVariant: Record<ButtonVariant, string> = {
    primary: colors.accent,
    secondary: colors.surfaceSubtle,
    outline: 'transparent',
    ghost: 'transparent',
    danger: colors.danger,
  };

  const textByVariant: Record<ButtonVariant, string> = {
    primary: colors.accentText,
    secondary: colors.text,
    outline: colors.text,
    ghost: colors.text,
    danger: colors.dangerText,
  };

  const heightBySize: Record<ButtonSize, number> = {
    sm: 40,
    md: 48,
    lg: 54,
  };

  const handlePress = () => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      hitSlop={size === 'sm' ? 4 : undefined}
      onPress={handlePress}
      disabled={isDisabled}
      onPressIn={() => {
        if (!reduced && !isDisabled) {
          scale.set(withSpring(0.965, SPRING_SNAPPY));
        }
      }}
      onPressOut={() => {
        if (!reduced) {
          scale.set(withSpring(1, SPRING_FLUID));
        }
      }}
      onHoverIn={() => {
        if (!reduced && !isDisabled) {
          translateY.set(withSpring(-1.5, SPRING_FLUID));
          scale.set(withSpring(1.01, SPRING_FLUID));
        }
      }}
      onHoverOut={() => {
        if (!reduced) {
          translateY.set(withSpring(0, SPRING_FLUID));
          scale.set(withSpring(1, SPRING_FLUID));
        }
      }}
      style={[
        styles.base,
        {
          height: heightBySize[size],
          backgroundColor: bgByVariant[variant],
          borderColor: variant === 'outline' ? colors.borderStrong : 'transparent',
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: isDisabled ? 0.45 : 1,
        },
        isDisabled ? WebNotAllowedStyle : WebPointerStyle,
        fullWidth && styles.fullWidth,
        style,
        animStyle,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={textByVariant[variant]} />
      ) : (
        <>
          {leftIcon}
          <Text
            numberOfLines={1}
            style={[
              size === 'sm' ? Typography.captionBold : Typography.bodyBold,
              { color: textByVariant[variant] },
            ]}>
            {label}
          </Text>
          {rightIcon}
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
  },
  fullWidth: {
    width: '100%',
  },
});
