import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CardBrand } from '../../domain/card';
import { palette, radius } from '../theme';

export interface CardBrandLogoProps {
  brand: CardBrand;
  testID?: string;
}

/**
 * The Visa and Mastercard marks, drawn with plain Views.
 *
 * No bitmap to decode, no SVG library, nothing to fetch — so the logo appears in
 * the same frame as the digit that reveals the brand. It also scales to any
 * density without going soft.
 */
export function CardBrandLogo({
  brand,
  testID = 'card-brand-logo',
}: CardBrandLogoProps) {
  if (brand === CardBrand.VISA) {
    return (
      <View
        testID={`${testID}-visa`}
        accessibilityLabel="Visa"
        style={styles.frame}
      >
        <Text style={styles.visaWordmark}>VISA</Text>
      </View>
    );
  }

  if (brand === CardBrand.MASTERCARD) {
    return (
      <View
        testID={`${testID}-mastercard`}
        accessibilityLabel="Mastercard"
        style={styles.frame}
      >
        <View style={styles.mastercardCircles}>
          <View style={[styles.circle, styles.circleRed]} />
          <View style={[styles.circle, styles.circleYellow]} />
        </View>
      </View>
    );
  }

  return <View testID={`${testID}-empty`} style={styles.frame} />;
}

const CIRCLE_SIZE = 20;

const styles = StyleSheet.create({
  frame: {
    width: 46,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surfaceSunken,
    overflow: 'hidden',
  },
  visaWordmark: {
    // Visa's mark is an italic serif-ish wordmark in its signature blue.
    color: '#1A1F71',
    fontSize: 14,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: 0.5,
  },
  mastercardCircles: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  circle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
  },
  circleRed: { backgroundColor: '#EB001B' },
  // The overlap is the whole point of the mark; the yellow disc sits on top and
  // the intersection reads as orange thanks to the alpha.
  circleYellow: {
    backgroundColor: 'rgba(247, 158, 27, 0.9)',
    marginLeft: -CIRCLE_SIZE / 2.6,
  },
});
