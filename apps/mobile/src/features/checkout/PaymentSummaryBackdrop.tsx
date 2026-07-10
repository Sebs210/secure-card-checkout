import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  detectBrand,
  maskCardNumber,
  type CardFormValues,
} from '../../domain/card';
import { formatCop } from '../../domain/money';
import type { CartQuote } from '../../domain/models';

import { Backdrop } from '../../ui/components/Backdrop';
import { Button } from '../../ui/components/Button';
import { CardBrandLogo } from '../../ui/components/CardBrandLogo';
import { palette, radius, spacing, typography } from '../../ui/theme';

export interface PaymentSummaryBackdropProps {
  visible: boolean;
  quote: CartQuote | null;
  card: CardFormValues | null;
  itemCount: number;
  submitting: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}

/**
 * Step 6: the payment summary.
 *
 * Every amount here comes from `POST /checkout/quote`, so the figure the
 * customer approves is the same one the server signs and charges. The app never
 * computes a total of its own.
 */
export function PaymentSummaryBackdrop({
  visible,
  quote,
  card,
  itemCount,
  submitting,
  onDismiss,
  onConfirm,
}: PaymentSummaryBackdropProps) {
  const brand = card ? detectBrand(card.number) : undefined;

  return (
    <Backdrop
      visible={visible}
      title="Payment summary"
      subtitle="Check the details before you pay."
      onDismiss={onDismiss}
      dismissible={!submitting}
      testID="summary-backdrop"
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        {card && brand ? (
          <View style={styles.cardRow} testID="summary-card">
            <CardBrandLogo brand={brand} />
            <View style={styles.flex}>
              <Text style={styles.cardNumber}>
                {maskCardNumber(card.number)}
              </Text>
              <Text style={styles.cardHolder} numberOfLines={1}>
                {card.holder.trim().toUpperCase()}
              </Text>
            </View>
            <Text style={styles.installments}>
              {card.installments === 1
                ? 'One payment'
                : `${card.installments}×`}
            </Text>
          </View>
        ) : null}

        {quote ? (
          <View style={styles.breakdown} testID="summary-breakdown">
            <Row
              label={`Subtotal (${itemCount} ${
                itemCount === 1 ? 'item' : 'items'
              })`}
              value={formatCop(quote.subtotalInCents)}
              testID="summary-subtotal"
            />
            <Row
              label="Processing fee"
              value={formatCop(quote.baseFeeInCents)}
              testID="summary-base-fee"
            />
            <Row
              label="Delivery"
              value={
                quote.deliveryFeeInCents === 0
                  ? 'Free'
                  : formatCop(quote.deliveryFeeInCents)
              }
              testID="summary-delivery-fee"
              highlight={quote.deliveryFeeInCents === 0}
            />

            <View style={styles.divider} />

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text testID="summary-total" style={styles.totalValue}>
                {formatCop(quote.totalInCents)}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.loading} testID="summary-loading">
            <ActivityIndicator color={palette.brand} />
            <Text style={styles.loadingLabel}>Calculating your total…</Text>
          </View>
        )}

        <Button
          label={quote ? `Pay ${formatCop(quote.totalInCents)}` : 'Pay'}
          onPress={onConfirm}
          disabled={!quote || !card}
          loading={submitting}
          testID="confirm-payment"
          style={styles.payButton}
        />

        <Text style={styles.disclaimer}>
          By paying you accept the merchant's terms and the processing of your
          personal data.
        </Text>
      </ScrollView>
    </Backdrop>
  );
}

function Row({
  label,
  value,
  testID,
  highlight,
}: {
  label: string;
  value: string;
  testID: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text
        testID={testID}
        style={[styles.rowValue, highlight && styles.rowValueHighlight]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: palette.surfaceSunken,
    marginBottom: spacing.lg,
  },
  cardNumber: {
    color: palette.ink,
    fontSize: typography.bodyStrong.size,
    fontWeight: '600',
  },
  cardHolder: { color: palette.inkMuted, fontSize: typography.caption.size },
  installments: { color: palette.inkMuted, fontSize: typography.caption.size },

  breakdown: { gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowLabel: { color: palette.inkMuted, fontSize: typography.body.size },
  rowValue: { color: palette.ink, fontSize: typography.body.size },
  rowValueHighlight: { color: palette.brand, fontWeight: '700' },
  divider: {
    height: 1,
    backgroundColor: palette.border,
    marginVertical: spacing.md,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: {
    color: palette.ink,
    fontSize: typography.heading.size,
    fontWeight: '600',
  },
  totalValue: {
    color: palette.ink,
    fontSize: typography.title.size,
    fontWeight: '700',
  },

  loading: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  loadingLabel: { color: palette.inkMuted, fontSize: typography.caption.size },

  payButton: { marginTop: spacing.xl },
  disclaimer: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
    color: palette.inkFaint,
    fontSize: typography.caption.size,
    textAlign: 'center',
    lineHeight: typography.caption.lineHeight,
  },
});
