import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { getOrCreateStateKey } from './app/secure-key';
import { buildStore } from './app/store';
import {
  dismissError,
  pollPaymentStatus,
  resetCheckout,
} from './features/checkout/checkout.slice';
import {
  selectCheckoutError,
  selectHasPaymentInFlight,
  selectPayment,
} from './features/checkout/checkout.selectors';
import { RootNavigator } from './navigation/RootNavigator';
import { SplashScreen } from './screens/SplashScreen';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { Toast } from './ui/components/Toast';
import { palette } from './ui/theme';

type Store = ReturnType<typeof buildStore>;

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const [bootError, setBootError] = useState(false);

  // The store cannot be built before the Keystore hands us the AES key: the
  // persisted slices are unreadable without it.
  useEffect(() => {
    let cancelled = false;

    getOrCreateStateKey()
      .then(key => {
        if (!cancelled) {
          setStore(buildStore(key));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBootError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const finishSplash = useCallback(() => setSplashDone(true), []);

  if (bootError) {
    // Without a key we would either persist in plaintext or crash on every
    // launch. Neither is acceptable, so surface it.
    throw new Error('Secure storage is unavailable on this device');
  }

  if (!store || !splashDone) {
    return (
      <SafeAreaProvider>
        <StatusBar
          barStyle="light-content"
          backgroundColor={palette.backLayer}
        />
        <SplashScreen onFinish={finishSplash} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={palette.surface} />
      <Provider store={store.store}>
        <PersistGate loading={<BootIndicator />} persistor={store.persistor}>
          <AppShell />
        </PersistGate>
      </Provider>
    </SafeAreaProvider>
  );
}

function BootIndicator() {
  return (
    <View style={styles.boot} testID="boot-indicator">
      <ActivityIndicator size="large" color={palette.brand} />
    </View>
  );
}

/**
 * Lives inside the Provider so it can react to the rehydrated state.
 *
 * Resuming the poll on cold start is what makes the app resilient: if it was
 * killed while a payment was PENDING, the user comes back to a screen that is
 * still tracking it rather than to a lost transaction.
 */
function AppShell() {
  const dispatch = useAppDispatch();
  const error = useAppSelector(selectCheckoutError);
  const payment = useAppSelector(selectPayment);
  const hasPaymentInFlight = useAppSelector(selectHasPaymentInFlight);

  useEffect(() => {
    if (hasPaymentInFlight && payment) {
      void dispatch(pollPaymentStatus(payment.id));
    }
    // Deliberately runs once, on the first render after rehydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ErrorBoundary onReset={() => dispatch(resetCheckout())}>
      <RootNavigator />
      <Toast message={error} onDismiss={() => dispatch(dismissError())} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
});
