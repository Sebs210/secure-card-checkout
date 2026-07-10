import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from 'react-native';
import {
  MIN_TOUCH_TARGET,
  palette,
  radius,
  scaleFont,
  spacing,
  typography,
} from '../theme';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  error?: string | null;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  secureTextEntry?: boolean;
  testID?: string;
  /** Rendered inside the field, on the right. Used for the card brand logo. */
  adornment?: React.ReactNode;
}

export function TextField({
  label,
  value,
  onChangeText,
  onBlur,
  placeholder,
  error,
  keyboardType,
  maxLength,
  autoCapitalize = 'none',
  secureTextEntry,
  testID,
  adornment,
}: TextFieldProps) {
  const { width } = useWindowDimensions();
  const hasError = Boolean(error);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>

      <View style={[styles.field, hasError && styles.fieldError]}>
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor={palette.inkFaint}
          keyboardType={keyboardType}
          maxLength={maxLength}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          secureTextEntry={secureTextEntry}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          // Never offer to save a card number to the OS autofill store.
          importantForAutofill="no"
          style={[
            styles.input,
            { fontSize: scaleFont(typography.body.size, width) },
          ]}
        />
        {adornment}
      </View>

      {/* The slot is always present so a field does not jump when it errors. */}
      <Text
        testID={testID ? `${testID}-error` : undefined}
        style={[styles.error, !hasError && styles.errorHidden]}
        numberOfLines={2}
      >
        {error ?? ' '}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.xs },
  label: {
    color: palette.inkMuted,
    fontSize: typography.caption.size,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    backgroundColor: palette.surface,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  fieldError: { borderColor: palette.danger },
  input: {
    flex: 1,
    color: palette.ink,
    paddingVertical: spacing.md,
  },
  error: {
    marginTop: spacing.xxs,
    minHeight: 16,
    color: palette.danger,
    fontSize: typography.caption.size,
  },
  errorHidden: { opacity: 0 },
});
