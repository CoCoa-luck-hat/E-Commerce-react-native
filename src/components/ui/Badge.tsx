import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type BadgeTone = 'neutral' | 'accent' | 'warm' | 'success' | 'warning' | 'danger' | 'info';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const colors = useTheme();

  const toneMap: Record<BadgeTone, { bg: string; fg: string }> = {
    neutral: { bg: colors.surfaceSubtle, fg: colors.textSecondary },
    accent: { bg: colors.accent, fg: colors.accentText },
    warm: { bg: colors.warmAccentSoft, fg: colors.warmAccent },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.infoSoft, fg: colors.info },
  };

  return (
    <View style={[styles.badge, { backgroundColor: toneMap[tone].bg }, style]}>
      <Text style={[Typography.micro, { color: toneMap[tone].fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
});
