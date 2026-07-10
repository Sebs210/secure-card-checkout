import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { palette, spacing, typography } from '../ui/theme';

export interface SplashScreenProps {
  onFinish: () => void;
  /** Shortened in tests; the animation itself is what gates the callback. */
  holdMs?: number;
}

const HOLD_MS = 900;

/**
 * A splash drawn in JavaScript rather than a native launch screen library.
 *
 * It doubles as the window in which the catalog and the checkout session are
 * fetched, so the first real screen is already populated when it appears.
 */
export function SplashScreen({
  onFinish,
  holdMs = HOLD_MS,
}: SplashScreenProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(12)).current;
  const ring = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(lift, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(ring, {
          toValue: 1,
          bounciness: 8,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(holdMs),
    ]);

    animation.start(({ finished }) => {
      if (finished) {
        onFinish();
      }
    });

    return () => animation.stop();
  }, [holdMs, lift, onFinish, opacity, ring]);

  return (
    <View style={styles.container} testID="splash-screen">
      <Animated.View
        style={[styles.mark, { opacity, transform: [{ scale: ring }] }]}
        accessibilityRole="image"
        accessibilityLabel="Secure Card Checkout"
      >
        <View style={styles.markInner} />
      </Animated.View>

      <Animated.View style={{ opacity, transform: [{ translateY: lift }] }}>
        <Text style={styles.title}>Secure Card Checkout</Text>
        <Text style={styles.subtitle}>
          Pay in seconds. Encrypted end to end.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.backLayer,
    gap: spacing.xl,
  },
  mark: {
    width: 88,
    height: 88,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: palette.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markInner: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.brand,
  },
  title: {
    color: palette.backLayerInk,
    fontSize: typography.title.size,
    fontWeight: typography.title.weight,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: spacing.xs,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    textAlign: 'center',
  },
});
