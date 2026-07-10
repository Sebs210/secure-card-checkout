import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  CardBrand,
  cvvLength,
  detectBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  validateCardForm,
  type CardFieldError,
  type CardFormValues,
} from '../../domain/card';
import { Backdrop } from '../../ui/components/Backdrop';
import { Button } from '../../ui/components/Button';
import { CardBrandLogo } from '../../ui/components/CardBrandLogo';
import { TextField } from '../../ui/components/TextField';
import { palette, spacing, typography } from '../../ui/theme';

export interface CardFormBackdropProps {
  visible: boolean;
  onDismiss: () => void;
  onSubmit: (values: CardFormValues) => void;
  /** Injected so the "expired card" rule is testable without faking timers. */
  now?: Date;
}

const MESSAGES: Record<CardFieldError, string> = {
  REQUIRED: 'This field is required',
  INCOMPLETE: 'This number is incomplete',
  INVALID_NUMBER: 'This card number is not valid',
  UNSUPPORTED_BRAND: 'Only Visa and Mastercard are accepted',
  EXPIRED: 'This card has expired',
  INVALID_EXPIRY: 'Use MM/YY',
  INVALID_CVV: 'Check the security code',
  INVALID_HOLDER: 'Enter the name as printed on the card',
  INVALID_INSTALLMENTS: 'Choose between 1 and 36 instalments',
};

const EMPTY: CardFormValues = {
  number: '',
  holder: '',
  expiry: '',
  cvv: '',
  installments: 1,
};

/**
 * Step 5: the card details.
 *
 * The PAN and the CVV live in this component's local state and nowhere else.
 * They are never dispatched to Redux, so they cannot reach the persisted store,
 * and they are gone the moment the sheet unmounts.
 */
export function CardFormBackdrop({
  visible,
  onDismiss,
  onSubmit,
  now = new Date(),
}: CardFormBackdropProps) {
  const [values, setValues] = useState<CardFormValues>(EMPTY);
  const [touched, setTouched] = useState<
    Partial<Record<keyof CardFormValues, boolean>>
  >({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const brand = useMemo(() => detectBrand(values.number), [values.number]);
  const errors = useMemo(() => validateCardForm(values, now), [values, now]);
  const isValid = Object.keys(errors).length === 0;

  const errorFor = (field: keyof CardFormValues): string | null => {
    const shouldShow = submitAttempted || touched[field];
    const error = errors[field];
    return shouldShow && error ? MESSAGES[error] : null;
  };

  const markTouched = (field: keyof CardFormValues) =>
    setTouched(previous => ({ ...previous, [field]: true }));

  const handleSubmit = () => {
    setSubmitAttempted(true);
    if (isValid) {
      onSubmit(values);
    }
  };

  return (
    <Backdrop
      visible={visible}
      title="Card details"
      subtitle="Your card is sent straight to the payment provider. We never see the number."
      onDismiss={onDismiss}
      testID="card-backdrop"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TextField
          testID="card-number"
          label="Card number"
          value={formatCardNumber(values.number)}
          onChangeText={text =>
            setValues(v => ({ ...v, number: digitsOnly(text) }))
          }
          onBlur={() => markTouched('number')}
          placeholder="4242 4242 4242 4242"
          keyboardType="number-pad"
          maxLength={19 + 4}
          error={errorFor('number')}
          adornment={
            brand === CardBrand.UNKNOWN ? undefined : (
              <CardBrandLogo brand={brand} />
            )
          }
        />

        <TextField
          testID="card-holder"
          label="Name on card"
          value={values.holder}
          onChangeText={holder => setValues(v => ({ ...v, holder }))}
          onBlur={() => markTouched('holder')}
          placeholder="ADA LOVELACE"
          autoCapitalize="characters"
          maxLength={60}
          error={errorFor('holder')}
        />

        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              testID="card-expiry"
              label="Expiry"
              value={formatExpiry(values.expiry)}
              onChangeText={text =>
                setValues(v => ({ ...v, expiry: digitsOnly(text) }))
              }
              onBlur={() => markTouched('expiry')}
              placeholder="MM/YY"
              keyboardType="number-pad"
              maxLength={5}
              error={errorFor('expiry')}
            />
          </View>

          <View style={styles.flex}>
            <TextField
              testID="card-cvv"
              label="Security code"
              value={values.cvv}
              onChangeText={text =>
                setValues(v => ({
                  ...v,
                  cvv: digitsOnly(text).slice(0, cvvLength(brand)),
                }))
              }
              onBlur={() => markTouched('cvv')}
              placeholder="123"
              keyboardType="number-pad"
              maxLength={cvvLength(brand)}
              secureTextEntry
              error={errorFor('cvv')}
            />
          </View>
        </View>

        <Text style={styles.sandboxNote} testID="sandbox-note">
          Sandbox: 4242 4242 4242 4242 is approved, 4111 1111 1111 1111 is
          declined. Any other number is rejected by the provider.
        </Text>

        <Button
          label="Review payment"
          onPress={handleSubmit}
          disabled={submitAttempted && !isValid}
          testID="review-payment"
          style={styles.submit}
        />
      </ScrollView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  sandboxNote: {
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    lineHeight: typography.caption.lineHeight,
  },
  submit: { marginBottom: spacing.md },
});
