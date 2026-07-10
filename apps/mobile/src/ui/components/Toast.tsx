import React, { useCallback, useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, palette, radius, spacing, typography } from '../theme';

export interface ToastProps {
  message: string | null;
  onDismiss: () => void;
  variant?: 'error' | 'success';
  durationMs?: number;
  testID?: string;
}

const DEFAULT_DURATION_MS = 4_000;

/**
 * The unhappy-path surface: a payment failure has to be visible without
 * stealing focus from the sheet the user is already in.
 */
export function Toast({
  message,
  onDismiss,
  variant = 'error',
  durationMs = DEFAULT_DURATION_MS,
  testID = 'toast',
}: ToastProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -120,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => finished && onDismiss());
  }, [onDismiss, opacity, translateY]);

  useEffect(() => {
    if (!message) {
      return;
    }
    // Screen readers do not announce a view that merely appears.
    AccessibilityInfo.announceForAccessibility(message);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 6,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(hide, durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs, hide, opacity, translateY]);

  if (!message) {
    return null;
  }

  return (
    <Animated.View
      testID={testID}
      accessibilityLiveRegion="assertive"
      style={[
        styles.container,
        { top: insets.top + spacing.sm, transform: [{ translateY }], opacity },
      ]}
      pointerEvents="box-none"
    >
      <Pressable
        testID={`${testID}-dismiss`}
        onPress={hide}
        accessibilityRole="alert"
        accessibilityLabel={message}
        style={[
          styles.toast,
          elevation.card,
          variant === 'error' ? styles.error : styles.success,
        ]}
      >
        <View
          style={[
            styles.stripe,
            {
              backgroundColor:
                variant === 'error' ? palette.danger : palette.success,
            },
          ]}
        />
        <Text style={styles.message} numberOfLines={3}>
          {message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 100,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingRight: spacing.lg,
    minHeight: 52,
  },
  stripe: { width: 4, alignSelf: 'stretch' },
  error: { backgroundColor: palette.dangerSoft },
  success: { backgroundColor: palette.brandSoft },
  message: {
    flex: 1,
    marginLeft: spacing.md,
    paddingVertical: spacing.md,
    color: palette.ink,
    fontSize: typography.body.size,
    lineHeight: typography.body.lineHeight,
  },
});
