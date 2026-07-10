import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import {
  MIN_TOUCH_TARGET,
  palette,
  radius,
  scaleFont,
  spacing,
  typography,
} from '../theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
  accessibilityHint?: string;
  style?: ViewStyle;
  icon?: React.ReactNode;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  testID,
  accessibilityHint,
  style,
  icon,
}: ButtonProps) {
  const { width } = useWindowDimensions();
  const isInert = disabled || loading;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isInert, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && !isInert && styles[`${variant}Pressed` as const],
        isInert && styles.inert,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          testID={`${testID ?? 'button'}-spinner`}
          color={
            variant === 'primary' || variant === 'danger'
              ? palette.surface
              : palette.ink
          }
        />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              styles[`${variant}Label` as const],
              isInert && styles.inertLabel,
              { fontSize: scaleFont(typography.bodyStrong.size, width) },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    // Let the label shrink rather than spill past the button's edge.
    flexShrink: 1,
  },
  label: {
    fontWeight: typography.bodyStrong.weight,
    textAlign: 'center',
    flexShrink: 1,
  },

  primary: { backgroundColor: palette.brand },
  primaryPressed: { backgroundColor: palette.brandPressed },
  primaryLabel: { color: palette.surface },

  secondary: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  secondaryPressed: { backgroundColor: palette.surfaceSunken },
  secondaryLabel: { color: palette.ink },

  ghost: { backgroundColor: 'transparent' },
  ghostPressed: { backgroundColor: palette.surfaceSunken },
  ghostLabel: { color: palette.inkMuted },

  danger: { backgroundColor: palette.danger },
  dangerPressed: { backgroundColor: '#B42318' },
  dangerLabel: { color: palette.surface },

  inert: { backgroundColor: palette.disabled, borderColor: palette.disabled },
  inertLabel: { color: palette.disabledInk },
});
