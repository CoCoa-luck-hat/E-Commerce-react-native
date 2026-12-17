import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-theme';
import { type ToastTone, useToastStore } from '@/stores/toast-store';

export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const dismiss = useToastStore((s) => s.dismiss);
  const { colors, scheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  if (!toast) return null;

  const iconByTone: Record<ToastTone, keyof typeof Ionicons.glyphMap> = {
    default: 'information-circle',
    success: 'checkmark-circle',
    warning: 'alert-circle',
    danger: 'close-circle',
  };

  // Pill uses colors.accent as bg: dark (#141413) in light mode, light (#F5F4F0) in dark mode.
  const accentByTone: Record<ToastTone, string> =
    scheme === 'dark'
      ? {
          default: colors.accentText,
          success: '#166534',
          warning: '#8A5608',
          danger: '#B91C1C',
        }
      : {
          default: colors.accentText,
          success: '#4ADE80',
          warning: '#FBBF24',
          danger: '#F87171',
        };

  return (
    <View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={[styles.portal, { top: insets.top + 10 }]}>
      <Animated.View
        key={toast.id}
        entering={
          reduced ? undefined : FadeInUp.duration(240).springify().damping(20).stiffness(240)
        }
        exiting={reduced ? undefined : FadeOutUp.duration(180)}>
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={toast.message}
          accessibilityHint="แตะเพื่อปิดข้อความแจ้งเตือน"
          onPress={dismiss}
          style={[
            styles.pill,
            WebPointerStyle,
            {
              backgroundColor: colors.accent,
            },
          ]}>
          <Ionicons name={iconByTone[toast.tone]} size={18} color={accentByTone[toast.tone]} />
          <Text style={[Typography.captionBold, styles.text, { color: colors.accentText }]}>
            {toast.message}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  portal: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    alignItems: 'center',
    zIndex: 9999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    borderRadius: Radius.pill,
    maxWidth: 460,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: {
    flexShrink: 1,
  },
});
