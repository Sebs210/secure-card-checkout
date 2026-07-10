import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Product } from '../../domain/models';
import { formatCop } from '../../domain/money';
import { ProductArtwork } from '../../ui/components/ProductArtwork';
import {
  elevation,
  palette,
  radius,
  scaleFont,
  scaleSize,
  spacing,
  typography,
} from '../../ui/theme';

export interface ProductCardProps {
  product: Product;
  quantityInCart: number;
  onAdd: () => void;
}

/**
 * The whole card adds the product, not just the round button.
 *
 * It used to navigate to the cart instead, which meant tapping a product you
 * had not added yet landed you on "Your cart is empty" — found by driving the
 * app on a device, not by any test.
 */
export function ProductCard({
  product,
  quantityInCart,
  onAdd,
}: ProductCardProps) {
  const { width } = useWindowDimensions();
  const canAdd = !product.isSoldOut && quantityInCart < product.availableStock;

  return (
    <Pressable
      testID={`product-${product.id}`}
      onPress={canAdd ? onAdd : undefined}
      disabled={!canAdd}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${formatCop(product.priceInCents)}`}
      accessibilityHint={canAdd ? 'Adds one unit to the cart' : undefined}
      style={({ pressed }) => [
        styles.card,
        elevation.card,
        pressed && canAdd && styles.pressed,
      ]}
    >
      <ProductArtwork artwork={product.imageUrl} size={scaleSize(84, width)} />

      <View style={styles.details}>
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            { fontSize: scaleFont(typography.heading.size, width) },
          ]}
        >
          {product.name}
        </Text>
        <Text numberOfLines={2} style={styles.description}>
          {product.description}
        </Text>

        <View style={styles.footer}>
          <Text
            style={[
              styles.price,
              { fontSize: scaleFont(typography.heading.size, width) },
            ]}
          >
            {formatCop(product.priceInCents)}
          </Text>

          {product.isSoldOut ? (
            <View testID={`sold-out-${product.id}`} style={styles.soldOut}>
              <Text style={styles.soldOutLabel}>Sold out</Text>
            </View>
          ) : (
            <Pressable
              testID={`add-${product.id}`}
              onPress={onAdd}
              disabled={!canAdd}
              accessibilityRole="button"
              accessibilityLabel={`Add ${product.name} to the cart`}
              accessibilityState={{ disabled: !canAdd }}
              hitSlop={8}
              style={({ pressed }) => [
                styles.addButton,
                !canAdd && styles.addButtonDisabled,
                pressed && canAdd && styles.addButtonPressed,
              ]}
            >
              <Text style={styles.addLabel}>
                {quantityInCart > 0 ? `${quantityInCart}` : '+'}
              </Text>
            </Pressable>
          )}
        </View>

        {!product.isSoldOut && product.availableStock <= 3 ? (
          <Text testID={`low-stock-${product.id}`} style={styles.lowStock}>
            Only {product.availableStock} left
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  pressed: { backgroundColor: palette.surfaceSunken },
  details: { flex: 1, justifyContent: 'space-between' },
  name: { color: palette.ink, fontWeight: typography.heading.weight },
  description: {
    marginTop: spacing.xxs,
    color: palette.inkMuted,
    fontSize: typography.caption.size,
    lineHeight: typography.caption.lineHeight,
  },
  footer: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  price: { color: palette.ink, fontWeight: '700' },
  addButton: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: palette.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonPressed: { backgroundColor: palette.brandPressed },
  addButtonDisabled: { backgroundColor: palette.disabled },
  addLabel: { color: palette.surface, fontWeight: '700', fontSize: 18 },
  soldOut: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: palette.surfaceSunken,
  },
  soldOutLabel: {
    color: palette.inkMuted,
    fontSize: typography.overline.size,
    fontWeight: typography.overline.weight,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  lowStock: {
    marginTop: spacing.xs,
    color: palette.warning,
    fontSize: typography.caption.size,
    fontWeight: '600',
  },
});
