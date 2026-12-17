import { useState, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  rightSlot?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  error,
  helperText,
  rightSlot,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}: InputProps) {
  const colors = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <Text style={[Typography.captionBold, { color: colors.text }]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : focused ? colors.accent : colors.border,
            borderWidth: focused || error ? 1.5 : 1,
            minHeight: multiline ? 92 : 48,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}>
        <TextInput
          accessibilityLabel={accessibilityLabel ?? label ?? rest.placeholder}
          accessibilityHint={accessibilityHint ?? helperText}
          placeholderTextColor={colors.textMuted}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            Typography.body,
            styles.input,
            { color: colors.text },
            Platform.OS === 'web' && styles.webInput,
            multiline && styles.multilineInput,
            style,
          ]}
          {...rest}
        />
        {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[Typography.caption, { color: colors.danger }]}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  inputRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  webInput: {
    outlineStyle: 'none' as never,
  },
  multilineInput: {
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  rightSlot: {
    marginLeft: Spacing.two,
    justifyContent: 'center',
  },
});
