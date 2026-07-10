import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import type { CardFormValues } from '../../domain/card';
import { aQuote } from '../../test-utils';
import { PaymentSummaryBackdrop } from './PaymentSummaryBackdrop';

const card: CardFormValues = {
  number: '4242424242424242',
  holder: 'ada lovelace',
  expiry: '0830',
  cvv: '123',
  installments: 1,
};

const renderSummary = (
  props: Partial<React.ComponentProps<typeof PaymentSummaryBackdrop>> = {},
) =>
  render(
    <PaymentSummaryBackdrop
      visible
      quote={aQuote()}
      card={card}
      itemCount={1}
      submitting={false}
      onDismiss={jest.fn()}
      onConfirm={jest.fn()}
      {...props}
    />,
  );

describe('PaymentSummaryBackdrop', () => {
  it('shows the server-computed breakdown', async () => {
    await renderSummary();

    expect(screen.getByTestId('summary-subtotal')).toHaveTextContent(
      '$ 429.900',
    );
    expect(screen.getByTestId('summary-base-fee')).toHaveTextContent('$ 1.500');
    expect(screen.getByTestId('summary-delivery-fee')).toHaveTextContent(
      '$ 8.000',
    );
    expect(screen.getByTestId('summary-total')).toHaveTextContent('$ 439.400');
  });

  it('celebrates free delivery rather than printing zero', async () => {
    await renderSummary({ quote: aQuote({ deliveryFeeInCents: 0 }) });

    expect(screen.getByTestId('summary-delivery-fee')).toHaveTextContent(
      'Free',
    );
  });

  it('puts the total on the pay button, so there is no doubt what is charged', async () => {
    await renderSummary();
    expect(screen.getByText('Pay $ 439.400')).toBeTruthy();
  });

  it('pluralises the item count', async () => {
    await renderSummary({ itemCount: 3 });
    expect(screen.getByText(/Subtotal \(3 items\)/)).toBeTruthy();
  });

  it('says "item" for a single unit', async () => {
    await renderSummary({ itemCount: 1 });
    expect(screen.getByText(/Subtotal \(1 item\)/)).toBeTruthy();
  });

  // The PAN is shown once, in the form. From here on only the last four digits.
  it('masks the card and never shows the full number', async () => {
    await renderSummary();

    expect(screen.getByText('•••• 4242')).toBeTruthy();
    expect(screen.queryByText('4242424242424242')).toBeNull();
  });

  it('shows the holder in the case the card is embossed in', async () => {
    await renderSummary();
    expect(screen.getByText('ADA LOVELACE')).toBeTruthy();
  });

  it('names the instalment plan', async () => {
    await renderSummary();
    expect(screen.getByText('One payment')).toBeTruthy();

    await renderSummary({ card: { ...card, installments: 12 } });
    expect(screen.getByText('12×')).toBeTruthy();
  });

  it('waits for the quote instead of inventing a total', async () => {
    await renderSummary({ quote: null });

    expect(screen.getByTestId('summary-loading')).toBeTruthy();
    expect(screen.queryByTestId('summary-total')).toBeNull();
  });

  it('cannot be paid without a quote', async () => {
    const onConfirm = jest.fn();
    await renderSummary({ quote: null, onConfirm });

    await fireEvent.press(screen.getByTestId('confirm-payment'));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms the payment when tapped', async () => {
    const onConfirm = jest.fn();
    await renderSummary({ onConfirm });

    await fireEvent.press(screen.getByTestId('confirm-payment'));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  // Tapping "Pay" twice while the first charge is in flight is how a double
  // charge starts. The button goes busy and the sheet stops being dismissible.
  it('cannot be tapped twice while submitting', async () => {
    const onConfirm = jest.fn();
    await renderSummary({ submitting: true, onConfirm });

    await fireEvent.press(screen.getByTestId('confirm-payment'));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTestId('confirm-payment-spinner')).toBeTruthy();
  });

  it('cannot be dismissed while submitting', async () => {
    const onDismiss = jest.fn();
    await renderSummary({ submitting: true, onDismiss });

    await fireEvent.press(screen.getByTestId('summary-backdrop-scrim'));
    await new Promise<void>(resolve => {
      setTimeout(resolve, 350);
    });

    expect(onDismiss).not.toHaveBeenCalled();
  });
});
