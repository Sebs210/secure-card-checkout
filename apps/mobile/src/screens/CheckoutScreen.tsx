import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import {
  selectCartItemCount,
  selectPaymentItems,
} from '../features/cart/cart.selectors';
import { CardFormBackdrop } from '../features/checkout/CardFormBackdrop';
import { PaymentSummaryBackdrop } from '../features/checkout/PaymentSummaryBackdrop';
import {
  beginCheckout,
  goToStep,
  loadCheckoutSession,
  loadQuote,
  submitPayment,
} from '../features/checkout/checkout.slice';
import {
  selectCheckoutStep,
  selectIsSubmitting,
  selectQuote,
} from '../features/checkout/checkout.selectors';
import type { CardFormValues } from '../domain/card';
import type { Customer, DeliveryAddress } from '../domain/models';
import { Button } from '../ui/components/Button';
import { TextField } from '../ui/components/TextField';
import { palette, radius, spacing, typography } from '../ui/theme';

const EMPTY_CUSTOMER: Customer = {
  email: '',
  fullName: '',
  phoneNumber: '',
  legalId: '',
};
const EMPTY_ADDRESS: DeliveryAddress = {
  addressLine: '',
  city: '',
  region: '',
  postalCode: '',
};

const isEmailValid = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

/** Step 4: contact and delivery, then the button that opens the card backdrop. */
export function CheckoutScreen() {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();

  const step = useAppSelector(selectCheckoutStep);
  const quote = useAppSelector(selectQuote);
  const submitting = useAppSelector(selectIsSubmitting);
  const items = useAppSelector(selectPaymentItems);
  const itemCount = useAppSelector(selectCartItemCount);

  const [customer, setCustomer] = useState<Customer>(EMPTY_CUSTOMER);
  const [address, setAddress] = useState<DeliveryAddress>(EMPTY_ADDRESS);
  const [card, setCard] = useState<CardFormValues | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  // Fetched once: the acceptance token is a short-lived JWT, and the quote must
  // reflect the cart the user is actually looking at.
  useEffect(() => {
    void dispatch(loadCheckoutSession());
  }, [dispatch]);

  useEffect(() => {
    void dispatch(loadQuote(items));
  }, [dispatch, items]);

  const detailsComplete =
    isEmailValid(customer.email) &&
    customer.fullName.trim().length >= 3 &&
    /^\d{7,15}$/.test(customer.phoneNumber) &&
    customer.legalId.trim().length > 0 &&
    address.addressLine.trim().length > 0 &&
    address.city.trim().length > 0 &&
    address.region.trim().length > 0 &&
    address.postalCode.trim().length > 0;

  const openCardForm = useCallback(() => {
    setShowErrors(true);
    if (detailsComplete) {
      dispatch(beginCheckout());
    }
  }, [detailsComplete, dispatch]);

  const handleCardSubmitted = useCallback(
    (values: CardFormValues) => {
      setCard(values);
      dispatch(goToStep('SUMMARY'));
    },
    [dispatch],
  );

  const handleConfirm = useCallback(() => {
    if (!card) {
      return;
    }
    void dispatch(
      submitPayment({
        cardForm: card,
        customer,
        deliveryAddress: address,
        items,
      }),
    );
  }, [address, card, customer, dispatch, items]);

  const error = (condition: boolean, message: string): string | null =>
    showErrors && condition ? message : null;

  return (
    <View style={styles.container} testID="checkout-screen">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Contact
        </Text>
        <View style={styles.card}>
          <TextField
            testID="customer-email"
            label="Email"
            value={customer.email}
            onChangeText={email => setCustomer(c => ({ ...c, email }))}
            placeholder="you@example.com"
            keyboardType="email-address"
            error={error(!isEmailValid(customer.email), 'Enter a valid email')}
          />
          <TextField
            testID="customer-name"
            label="Full name"
            value={customer.fullName}
            onChangeText={fullName => setCustomer(c => ({ ...c, fullName }))}
            placeholder="Ada Lovelace"
            autoCapitalize="words"
            error={error(
              customer.fullName.trim().length < 3,
              'Enter your full name',
            )}
          />
          <TextField
            testID="customer-phone"
            label="Phone"
            value={customer.phoneNumber}
            onChangeText={phoneNumber =>
              setCustomer(c => ({
                ...c,
                phoneNumber: phoneNumber.replace(/\D/g, ''),
              }))
            }
            placeholder="3001234567"
            keyboardType="phone-pad"
            maxLength={15}
            error={error(
              !/^\d{7,15}$/.test(customer.phoneNumber),
              'Enter 7 to 15 digits',
            )}
          />
          <TextField
            testID="customer-legal-id"
            label="ID number"
            value={customer.legalId}
            onChangeText={legalId => setCustomer(c => ({ ...c, legalId }))}
            placeholder="1020304050"
            keyboardType="number-pad"
            error={error(
              customer.legalId.trim().length === 0,
              'Enter your ID number',
            )}
          />
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Delivery
        </Text>
        <View style={styles.card}>
          <TextField
            testID="address-line"
            label="Address"
            value={address.addressLine}
            onChangeText={addressLine =>
              setAddress(a => ({ ...a, addressLine }))
            }
            placeholder="Cra 7 # 71-21"
            autoCapitalize="words"
            error={error(
              address.addressLine.trim().length === 0,
              'Enter your address',
            )}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                testID="address-city"
                label="City"
                value={address.city}
                onChangeText={city => setAddress(a => ({ ...a, city }))}
                placeholder="Bogota"
                autoCapitalize="words"
                error={error(address.city.trim().length === 0, 'Required')}
              />
            </View>
            <View style={styles.flex}>
              <TextField
                testID="address-region"
                label="Region"
                value={address.region}
                onChangeText={region => setAddress(a => ({ ...a, region }))}
                placeholder="Cundinamarca"
                autoCapitalize="words"
                error={error(address.region.trim().length === 0, 'Required')}
              />
            </View>
          </View>
          <TextField
            testID="address-postal-code"
            label="Postal code"
            value={address.postalCode}
            onChangeText={postalCode => setAddress(a => ({ ...a, postalCode }))}
            placeholder="110231"
            keyboardType="number-pad"
            maxLength={10}
            error={error(address.postalCode.trim().length === 0, 'Required')}
          />
        </View>

        <Button
          label="Pay with credit card"
          onPress={openCardForm}
          testID="pay-with-credit-card"
          style={styles.payButton}
        />
        <Text style={styles.reassurance}>
          Your card details go straight to the payment provider over TLS. This
          app and its backend never store them.
        </Text>
      </ScrollView>

      <CardFormBackdrop
        visible={step === 'CARD'}
        onDismiss={() => dispatch(goToStep('CART'))}
        onSubmit={handleCardSubmitted}
      />

      <PaymentSummaryBackdrop
        visible={step === 'SUMMARY'}
        quote={quote}
        card={card}
        itemCount={itemCount}
        submitting={submitting}
        onDismiss={() => dispatch(goToStep('CARD'))}
        onConfirm={handleConfirm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.surfaceSunken },
  content: { padding: spacing.lg },
  sectionTitle: {
    marginBottom: spacing.sm,
    color: palette.ink,
    fontSize: typography.heading.size,
    fontWeight: typography.heading.weight,
  },
  card: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    marginBottom: spacing.lg,
    backgroundColor: palette.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  payButton: { marginTop: spacing.sm },
  reassurance: {
    marginTop: spacing.md,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    lineHeight: typography.caption.lineHeight,
    textAlign: 'center',
  },
});
