import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  elevation,
  palette,
  radius,
  scaleFont,
  spacing,
  typography,
} from '../theme';

export interface BackdropProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onDismiss: () => void;
  children: React.ReactNode;
  testID?: string;
  /** Blocks dismissal while a payment is in flight. */
  dismissible?: boolean;
}

const ANIMATION_MS = 260;
/** Drag this far, or flick faster than the velocity threshold, and it closes. */
const DISMISS_DISTANCE_RATIO = 0.28;
const DISMISS_VELOCITY = 0.7;

/**
 * Material's backdrop: a persistent back layer with a front layer that slides
 * up over it.
 *
 * Built on RN's own `Animated` and `PanResponder` rather than Reanimated or
 * Gesture Handler. That keeps the native dependency surface at four libraries
 * on a React Native version that is only weeks old, and the animation runs on
 * the UI thread all the same because every driven property is transform/opacity
 * (`useNativeDriver: true`).
 */
export function Backdrop({
  visible,
  title,
  subtitle,
  onDismiss,
  children,
  testID,
  dismissible = true,
}: BackdropProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const translateY = useRef(new Animated.Value(height)).current;
  const scrimOpacity = useRef(new Animated.Value(0)).current;

  const animateTo = useCallback(
    (toValue: number, opacity: number, onDone?: () => void) => {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue,
          duration: ANIMATION_MS,
          easing: Easing.bezier(0.2, 0, 0, 1),
          useNativeDriver: true,
        }),
        Animated.timing(scrimOpacity, {
          toValue: opacity,
          duration: ANIMATION_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => finished && onDone?.());
    },
    [translateY, scrimOpacity],
  );

  const close = useCallback(() => {
    if (!dismissible) {
      return;
    }
    Keyboard.dismiss();
    animateTo(height, 0, onDismiss);
  }, [animateTo, dismissible, height, onDismiss]);

  useEffect(() => {
    if (visible) {
      translateY.setValue(height);
      animateTo(0, 1);
    }
  }, [visible, height, animateTo, translateY]);

  // Android's hardware back button must close the sheet, not the screen behind it.
  useEffect(() => {
    if (!visible) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!dismissible) {
          return true;
        }
        close();
        return true;
      },
    );
    return () => subscription.remove();
  }, [visible, dismissible, close]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Claim the gesture only for a deliberate downward drag, so a scroll
        // inside the sheet still scrolls.
        onMoveShouldSetPanResponder: (_event, gesture) =>
          dismissible &&
          gesture.dy > 6 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_event, gesture) => {
          if (gesture.dy > 0) {
            translateY.setValue(gesture.dy);
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          const flung = gesture.vy > DISMISS_VELOCITY;
          const dragged = gesture.dy > height * DISMISS_DISTANCE_RATIO;

          if (flung || dragged) {
            close();
            return;
          }
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 2,
          }).start();
        },
      }),
    [close, dismissible, height, translateY],
  );

  if (!visible) {
    return null;
  }

  return (
    <View
      style={StyleSheet.absoluteFill}
      testID={testID}
      pointerEvents="box-none"
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.scrim,
          { opacity: scrimOpacity },
        ]}
      >
        <Pressable
          testID={`${testID ?? 'backdrop'}-scrim`}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetContainer}
        pointerEvents="box-none"
      >
        <Animated.View
          testID={`${testID ?? 'backdrop'}-sheet`}
          style={[
            styles.sheet,
            elevation.sheet,
            {
              transform: [{ translateY }],
              paddingBottom: insets.bottom + spacing.lg,
            },
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.grabArea}>
            {dismissible ? <View style={styles.grabber} /> : null}

            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { fontSize: scaleFont(typography.title.size, height) },
              ]}
            >
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>

          <View style={styles.body}>{children}</View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: palette.scrim },
  sheetContainer: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    // Never let the sheet swallow the whole screen: the back layer must stay
    // visible, which is what makes it a backdrop rather than a modal.
    maxHeight: '88%',
  },
  grabArea: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: palette.borderStrong,
    marginBottom: spacing.lg,
  },
  title: {
    color: palette.ink,
    fontWeight: typography.title.weight,
  },
  subtitle: {
    marginTop: spacing.xs,
    color: palette.inkMuted,
    fontSize: typography.caption.size,
    lineHeight: typography.caption.lineHeight,
  },
  body: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
});
