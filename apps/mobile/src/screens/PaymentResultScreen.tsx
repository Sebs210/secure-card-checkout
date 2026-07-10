import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppSelector } from '../app/hooks';
import {
  selectIsPolling,
  selectPayment,
} from '../features/checkout/checkout.selectors';
import { formatCop } from '../domain/money';
import { PaymentStatus } from '../domain/models';
import { Button } from '../ui/components/Button';
import { palette, radius, spacing, typography } from '../ui/theme';

export interface PaymentResultScreenProps {
  onBackToStore: () => void;
}

interface Presentation {
  glyph: string;
  tint: string;
  background: string;
  title: string;
  body: string;
}

const PRESENTATION: Record<PaymentStatus, Presentation> = {
  APPROVED: {
    glyph: '✓',
    tint: palette.success,
    background: palette.brandSoft,
    title: 'Payment approved',
    body: 'Your order is confirmed and will be on its way shortly.',
  },
  DECLINED: {
    glyph: '✕',
    tint: palette.danger,
    background: palette.dangerSoft,
    title: 'Payment declined',
    body: 'Your bank turned this payment down. No money was taken. Try another card.',
  },
  ERROR: {
    glyph: '!',
    tint: palette.danger,
    background: palette.dangerSoft,
    title: 'Payment failed',
    body: 'Something went wrong while processing the payment. No money was taken.',
  },
  VOIDED: {
    glyph: '↺',
    tint: palette.warning,
    background: '#FEF0C7',
    title: 'Payment voided',
    body: 'This payment was annulled. No money was taken.',
  },
  PENDING: {
    glyph: '…',
    tint: palette.inkMuted,
    background: palette.surfaceSunken,
    title: 'Payment in progress',
    body: 'We are waiting for your bank. This screen updates on its own.',
  },
};

/** Step 7: the final transaction status, then back to the store. */
export function PaymentResultScreen({
  onBackToStore,
}: PaymentResultScreenProps) {
  const payment = useAppSelector(selectPayment);
  const polling = useAppSelector(selectIsPolling);
  const insets = useSafeAreaInsets();

  if (!payment) {
    return (
      <View style={styles.centered} testID="result-empty">
        <Text style={styles.body}>There is no payment to show.</Text>
        <Button
          label="Back to the store"
          onPress={onBackToStore}
          testID="back-to-store"
        />
      </View>
    );
  }

  const presentation = PRESENTATION[payment.status];
  const isPending = payment.status === PaymentStatus.PENDING;

  return (
    <ScrollView
      testID={`result-${payment.status.toLowerCase()}`}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      <View
        style={[styles.badge, { backgroundColor: presentation.background }]}
      >
        {isPending && polling ? (
          <ActivityIndicator
            testID="result-spinner"
            color={presentation.tint}
            size="large"
          />
        ) : (
          <Text style={[styles.glyph, { color: presentation.tint }]}>
            {presentation.glyph}
          </Text>
        )}
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        {presentation.title}
      </Text>
      <Text style={styles.body}>{presentation.body}</Text>

      {payment.statusMessage ? (
        <Text testID="result-status-message" style={styles.statusMessage}>
          {payment.statusMessage}
        </Text>
      ) : null}

      <View style={styles.receipt} testID="result-receipt">
        <Receipt
          label="Transaction number"
          value={payment.reference}
          testID="result-reference"
        />
        <Receipt
          label="Amount"
          value={formatCop(payment.totalInCents)}
          testID="result-amount"
        />
        <Receipt
          label="Card"
          value={`${payment.cardBrand} •••• ${payment.cardLastFour}`}
          testID="result-card"
        />
        <Receipt
          label="Instalments"
          value={
            payment.installments === 1
              ? 'One payment'
              : `${payment.installments}`
          }
          testID="result-installments"
        />
      </View>

      <Button
        label={isPending ? 'Back to the store' : 'Continue shopping'}
        onPress={onBackToStore}
        variant={
          payment.status === PaymentStatus.APPROVED ? 'primary' : 'secondary'
        }
        testID="back-to-store"
        style={styles.action}
      />

      {isPending ? (
        <Text style={styles.footnote}>
          You can safely leave this screen. We keep processing the payment and
          it will be waiting for you when you come back.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function Receipt({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID: string;
}) {
  return (
    <View style={styles.receiptRow}>
      <Text style={styles.receiptLabel}>{label}</Text>
      <Text testID={testID} style={styles.receiptValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: palette.surface,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: palette.surface,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  glyph: { fontSize: 44, fontWeight: '700', lineHeight: 52 },
  title: {
    fontSize: typography.title.size,
    fontWeight: typography.title.weight,
    color: palette.ink,
    textAlign: 'center',
  },
  body: {
    marginTop: spacing.sm,
    color: palette.inkMuted,
    fontSize: typography.body.size,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
  statusMessage: {
    marginTop: spacing.sm,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  receipt: {
    alignSelf: 'stretch',
    marginTop: spacing.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: palette.surfaceSunken,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  receiptLabel: { color: palette.inkMuted, fontSize: typography.caption.size },
  receiptValue: {
    flexShrink: 1,
    color: palette.ink,
    fontSize: typography.caption.size,
    fontWeight: '600',
  },
  action: { alignSelf: 'stretch', marginTop: spacing.xl },
  footnote: {
    marginTop: spacing.md,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    textAlign: 'center',
    lineHeight: typography.caption.lineHeight,
  },
});
