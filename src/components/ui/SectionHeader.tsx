import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography, WebPointerStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface SectionHeaderProps {
  kicker?: string;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SectionHeader({ kicker, title, actionLabel, onAction }: SectionHeaderProps) {
  const colors = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        {kicker ? (
          <Text style={[Typography.micro, { color: colors.warmAccent }]}>{kicker}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[Typography.subtitle, { color: colors.text }]}>
          {title}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${title}`}
          onPress={onAction}
          style={[styles.actionBtn, WebPointerStyle]}
          hitSlop={10}>
          <Text style={[Typography.captionBold, { color: colors.textSecondary }]}>
            {actionLabel}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 36,
    paddingVertical: 6,
  },
});
