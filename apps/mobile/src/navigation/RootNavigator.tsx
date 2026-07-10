import {
  NavigationContainer,
  type NavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { resetCheckout } from '../features/checkout/checkout.slice';
import { clearCart } from '../features/cart/cart.slice';
import { selectCheckoutStep } from '../features/checkout/checkout.selectors';
import { loadProducts } from '../features/products/products.slice';
import { CartScreen } from '../screens/CartScreen';
import { CheckoutScreen } from '../screens/CheckoutScreen';
import { PaymentResultScreen } from '../screens/PaymentResultScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { palette, typography } from '../ui/theme';

export type RootStackParamList = {
  Products: undefined;
  Cart: undefined;
  Checkout: undefined;
  Result: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const dispatch = useAppDispatch();
  const step = useAppSelector(selectCheckoutStep);
  const navigationRef =
    useRef<NavigationContainerRef<RootStackParamList>>(null);

  // The payment lifecycle drives navigation, not the other way round. A payment
  // that settles while the app is backgrounded still lands on the result screen.
  //
  // The second branch matters as much as the first: submitPayment.pending moves
  // the step to PROCESSING, which sends us to Result. If the charge is then
  // rejected, the step falls back to SUMMARY, and without this the user is
  // stranded on a Result screen that has no payment to show.
  useEffect(() => {
    if (step === 'PROCESSING' || step === 'RESULT') {
      navigationRef.current?.navigate('Result');
      return;
    }
    if (step === 'CARD' || step === 'SUMMARY') {
      navigationRef.current?.navigate('Checkout');
    }
  }, [step]);

  const backToStore = () => {
    dispatch(resetCheckout());
    void dispatch(loadProducts());
    navigationRef.current?.reset({ index: 0, routes: [{ name: 'Products' }] });
  };

  const finishAndReturn = () => {
    // The units are ours now; an approved order must not linger in the cart.
    dispatch(clearCart());
    backToStore();
  };

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerTintColor: palette.ink,
          headerTitleStyle: { fontWeight: typography.heading.weight },
          headerStyle: { backgroundColor: palette.surface },
          contentStyle: { backgroundColor: palette.surfaceSunken },
        }}
      >
        <Stack.Screen name="Products" options={{ title: 'Store' }}>
          {({ navigation }) => (
            <ProductsScreen onOpenCart={() => navigation.navigate('Cart')} />
          )}
        </Stack.Screen>

        <Stack.Screen name="Cart" options={{ title: 'Your cart' }}>
          {({ navigation }) => (
            <CartScreen
              onCheckout={() => navigation.navigate('Checkout')}
              onContinueShopping={() => navigation.navigate('Products')}
            />
          )}
        </Stack.Screen>

        <Stack.Screen
          name="Checkout"
          options={{ title: 'Checkout' }}
          component={CheckoutScreen}
        />

        <Stack.Screen
          name="Result"
          options={{
            title: 'Payment',
            headerBackVisible: false,
            gestureEnabled: false,
          }}
        >
          {() => <PaymentResultScreen onBackToStore={finishAndReturn} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}
