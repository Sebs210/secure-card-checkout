import React, { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { addItem } from '../features/cart/cart.slice';
import {
  selectCartItemCount,
  selectCartSubtotalInCents,
} from '../features/cart/cart.selectors';
import { ProductCard } from '../features/products/ProductCard';
import { loadProducts } from '../features/products/products.slice';
import { formatCop } from '../domain/money';
import { Button } from '../ui/components/Button';
import {
  elevation,
  palette,
  scaleFont,
  spacing,
  typography,
} from '../ui/theme';

export interface ProductsScreenProps {
  onOpenCart: () => void;
}

export function ProductsScreen({ onOpenCart }: ProductsScreenProps) {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const products = useAppSelector(state => state.products.items);
  const status = useAppSelector(state => state.products.status);
  const cartLines = useAppSelector(state => state.cart.lines);
  const itemCount = useAppSelector(selectCartItemCount);
  const subtotal = useAppSelector(selectCartSubtotalInCents);

  useEffect(() => {
    if (status === 'idle') {
      void dispatch(loadProducts());
    }
  }, [dispatch, status]);

  const refresh = useCallback(() => {
    void dispatch(loadProducts());
  }, [dispatch]);

  const quantityOf = useCallback(
    (productId: string) =>
      cartLines.find(line => line.productId === productId)?.quantity ?? 0,
    [cartLines],
  );

  if (status === 'loading' && products.length === 0) {
    return (
      <View style={styles.centered} testID="products-loading">
        <ActivityIndicator size="large" color={palette.brand} />
      </View>
    );
  }

  return (
    <View style={styles.container} testID="products-screen">
      <FlatList
        data={products}
        keyExtractor={product => product.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: itemCount > 0 ? 120 : spacing.xl + insets.bottom },
        ]}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        refreshControl={
          <RefreshControl
            refreshing={status === 'loading' && products.length > 0}
            onRefresh={refresh}
            tintColor={palette.brand}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { fontSize: scaleFont(typography.display.size, width) },
              ]}
            >
              The Store
            </Text>
            <Text style={styles.caption}>
              {products.length} products · free delivery over{' '}
              {formatCop(20_000_000)}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.centered} testID="products-empty">
            <Text style={styles.caption}>
              {status === 'failed'
                ? 'The catalog could not be loaded. Pull down to try again.'
                : 'No products available right now.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            quantityInCart={quantityOf(item.id)}
            onAdd={() =>
              dispatch(
                addItem({
                  productId: item.id,
                  availableStock: item.availableStock,
                }),
              )
            }
            onOpen={onOpenCart}
          />
        )}
      />

      {itemCount > 0 ? (
        <View
          testID="cart-bar"
          style={[
            styles.cartBar,
            elevation.sheet,
            { paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={styles.cartSummary}>
            <Text style={styles.cartCount}>
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </Text>
            <Text style={styles.cartTotal}>{formatCop(subtotal)}</Text>
          </View>
          <Button
            label="Go to cart"
            onPress={onOpenCart}
            testID="go-to-cart"
            style={styles.cartButton}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.surfaceSunken },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  list: { padding: spacing.lg },
  header: { marginBottom: spacing.lg },
  title: { color: palette.ink, fontWeight: typography.display.weight },
  caption: {
    marginTop: spacing.xs,
    color: palette.inkMuted,
    fontSize: typography.caption.size,
    textAlign: 'center',
  },
  cartBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: palette.surface,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  cartSummary: { flex: 1 },
  cartCount: { color: palette.inkMuted, fontSize: typography.caption.size },
  cartTotal: {
    color: palette.ink,
    fontSize: typography.heading.size,
    fontWeight: '700',
  },
  cartButton: { flexGrow: 0, paddingHorizontal: spacing.xl },
});
