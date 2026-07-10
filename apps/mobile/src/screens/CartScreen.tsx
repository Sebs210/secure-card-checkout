import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import {
  selectCartEntries,
  selectCartSubtotalInCents,
  selectIsCartEmpty,
} from '../features/cart/cart.selectors';
import { addItem, removeItem, removeLine } from '../features/cart/cart.slice';
import { formatCop } from '../domain/money';
import { Button } from '../ui/components/Button';
import { ProductArtwork } from '../ui/components/ProductArtwork';
import {
  MIN_TOUCH_TARGET,
  palette,
  radius,
  spacing,
  typography,
} from '../ui/theme';

export interface CartScreenProps {
  onCheckout: () => void;
  onContinueShopping: () => void;
}

/** Step 3 of the flow: the customer picks 1 or N units of each item. */
export function CartScreen({
  onCheckout,
  onContinueShopping,
}: CartScreenProps) {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();

  const entries = useAppSelector(selectCartEntries);
  const subtotal = useAppSelector(selectCartSubtotalInCents);
  const isEmpty = useAppSelector(selectIsCartEmpty);

  if (isEmpty) {
    return (
      <View style={styles.empty} testID="cart-empty">
        <Text style={styles.emptyTitle}>Your cart is empty</Text>
        <Text style={styles.emptyBody}>Add a product to get started.</Text>
        <Button
          label="Browse the store"
          onPress={onContinueShopping}
          testID="browse-store"
        />
      </View>
    );
  }

  return (
    <View style={styles.container} testID="cart-screen">
      <ScrollView contentContainerStyle={styles.list}>
        {entries.map(({ product, quantity, lineTotalInCents }) => {
          const canIncrement = quantity < product.availableStock;

          return (
            <View
              key={product.id}
              style={styles.row}
              testID={`cart-line-${product.id}`}
            >
              <ProductArtwork artwork={product.imageUrl} size={64} />

              <View style={styles.rowDetails}>
                <Text numberOfLines={1} style={styles.name}>
                  {product.name}
                </Text>
                <Text style={styles.unitPrice}>
                  {formatCop(product.priceInCents)} each
                </Text>

                <View style={styles.stepper}>
                  <Pressable
                    testID={`decrement-${product.id}`}
                    onPress={() =>
                      dispatch(removeItem({ productId: product.id }))
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Remove one ${product.name}`}
                    hitSlop={6}
                    style={styles.stepperButton}
                  >
                    <Text style={styles.stepperGlyph}>−</Text>
                  </Pressable>

                  <Text
                    testID={`quantity-${product.id}`}
                    style={styles.quantity}
                  >
                    {quantity}
                  </Text>

                  <Pressable
                    testID={`increment-${product.id}`}
                    disabled={!canIncrement}
                    onPress={() =>
                      dispatch(
                        addItem({
                          productId: product.id,
                          availableStock: product.availableStock,
                        }),
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Add one ${product.name}`}
                    accessibilityState={{ disabled: !canIncrement }}
                    hitSlop={6}
                    style={[
                      styles.stepperButton,
                      !canIncrement && styles.stepperDisabled,
                    ]}
                  >
                    <Text style={styles.stepperGlyph}>+</Text>
                  </Pressable>

                  <Pressable
                    testID={`remove-${product.id}`}
                    onPress={() =>
                      dispatch(removeLine({ productId: product.id }))
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${product.name} from the cart`}
                    hitSlop={6}
                    style={styles.removeButton}
                  >
                    <Text style={styles.removeLabel}>Remove</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.lineTotal}>
                {formatCop(lineTotalInCents)}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
      >
        <View style={styles.subtotalRow}>
          <Text style={styles.subtotalLabel}>Subtotal</Text>
          <Text testID="cart-subtotal" style={styles.subtotalValue}>
            {formatCop(subtotal)}
          </Text>
        </View>
        <Text style={styles.footnote}>
          Fees and delivery are calculated at checkout.
        </Text>
        <Button
          label="Continue to checkout"
          onPress={onCheckout}
          testID="continue-to-checkout"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.surfaceSunken },
  list: { padding: spacing.lg, gap: spacing.md },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  rowDetails: { flex: 1 },
  name: {
    color: palette.ink,
    fontSize: typography.bodyStrong.size,
    fontWeight: '600',
  },
  unitPrice: {
    marginTop: spacing.xxs,
    color: palette.inkMuted,
    fontSize: typography.caption.size,
  },
  stepper: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDisabled: { opacity: 0.4 },
  stepperGlyph: { fontSize: 18, color: palette.ink, lineHeight: 20 },
  quantity: {
    minWidth: 24,
    textAlign: 'center',
    color: palette.ink,
    fontWeight: '700',
  },
  removeButton: {
    marginLeft: 'auto',
    minHeight: MIN_TOUCH_TARGET / 2,
    justifyContent: 'center',
  },
  removeLabel: {
    color: palette.danger,
    fontSize: typography.caption.size,
    fontWeight: '600',
  },
  lineTotal: { color: palette.ink, fontWeight: '700' },

  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: palette.surface,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  subtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  subtotalLabel: { color: palette.inkMuted, fontSize: typography.body.size },
  subtotalValue: {
    color: palette.ink,
    fontSize: typography.title.size,
    fontWeight: '700',
  },
  footnote: {
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    marginBottom: spacing.sm,
  },

  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: palette.surfaceSunken,
  },
  emptyTitle: {
    fontSize: typography.title.size,
    fontWeight: '700',
    color: palette.ink,
  },
  emptyBody: { color: palette.inkMuted, marginBottom: spacing.md },
});
