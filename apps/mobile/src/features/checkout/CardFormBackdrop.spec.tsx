import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { CardFormBackdrop } from './CardFormBackdrop';

const NOW = new Date('2026-07-10T12:00:00.000Z');

const renderForm = (onSubmit = jest.fn()) =>
  render(
    <CardFormBackdrop
      visible
      onDismiss={jest.fn()}
      onSubmit={onSubmit}
      now={NOW}
    />,
  ).then(() => onSubmit);

const fillValidCard = async () => {
  await fireEvent.changeText(
    screen.getByTestId('card-number'),
    '4242424242424242',
  );
  await fireEvent.changeText(screen.getByTestId('card-holder'), 'ADA LOVELACE');
  await fireEvent.changeText(screen.getByTestId('card-expiry'), '0830');
  await fireEvent.changeText(screen.getByTestId('card-cvv'), '123');
};

describe('CardFormBackdrop', () => {
  it('formats the card number in groups of four as the user types', async () => {
    await renderForm();

    await fireEvent.changeText(
      screen.getByTestId('card-number'),
      '4242424242424242',
    );

    expect(screen.getByTestId('card-number').props.value).toBe(
      '4242 4242 4242 4242',
    );
  });

  it('reveals the Visa logo as soon as the brand is knowable', async () => {
    await renderForm();

    expect(screen.queryByTestId('card-brand-logo-visa')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('card-number'), '4');
    expect(screen.getByTestId('card-brand-logo-visa')).toBeTruthy();
  });

  it('reveals the Mastercard logo for the 2-series range', async () => {
    await renderForm();

    await fireEvent.changeText(screen.getByTestId('card-number'), '2221');

    expect(screen.getByTestId('card-brand-logo-mastercard')).toBeTruthy();
  });

  it('formats the expiry as MM/YY', async () => {
    await renderForm();

    await fireEvent.changeText(screen.getByTestId('card-expiry'), '0830');

    expect(screen.getByTestId('card-expiry').props.value).toBe('08/30');
  });

  it('masks the security code', async () => {
    await renderForm();
    expect(screen.getByTestId('card-cvv').props.secureTextEntry).toBe(true);
  });

  it('tells the user which sandbox cards work', async () => {
    await renderForm();
    expect(screen.getByTestId('sandbox-note')).toBeTruthy();
  });

  // Errors appear only after a field is left or the form is submitted, so the
  // user is not scolded while still typing the first digit.
  it('stays quiet while the user is still typing', async () => {
    await renderForm();

    await fireEvent.changeText(screen.getByTestId('card-number'), '4242');

    expect(screen.queryByText('This number is incomplete')).toBeNull();
  });

  it('reports an incomplete number once the field is left', async () => {
    await renderForm();

    await fireEvent.changeText(screen.getByTestId('card-number'), '4242');
    await fireEvent(screen.getByTestId('card-number'), 'blur');

    expect(screen.getByText('This number is incomplete')).toBeTruthy();
  });

  it('reports every problem when an empty form is submitted', async () => {
    const onSubmit = await renderForm();

    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(
      screen.getAllByText('This field is required').length,
    ).toBeGreaterThanOrEqual(4);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects an unsupported brand', async () => {
    await renderForm();

    await fireEvent.changeText(
      screen.getByTestId('card-number'),
      '3782822463100005',
    );
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(
      screen.getByText('Only Visa and Mastercard are accepted'),
    ).toBeTruthy();
  });

  it('rejects a number that fails the checksum', async () => {
    await renderForm();

    await fireEvent.changeText(
      screen.getByTestId('card-number'),
      '4242424242424243',
    );
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(screen.getByText('This card number is not valid')).toBeTruthy();
  });

  it('rejects an expired card', async () => {
    await renderForm();

    await fillValidCard();
    await fireEvent.changeText(screen.getByTestId('card-expiry'), '0125');
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(screen.getByText('This card has expired')).toBeTruthy();
  });

  it('hands a valid card upwards', async () => {
    const onSubmit = await renderForm();

    await fillValidCard();
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(onSubmit).toHaveBeenCalledWith({
      number: '4242424242424242',
      holder: 'ADA LOVELACE',
      expiry: '0830',
      cvv: '123',
      installments: 1,
    });
  });

  it('accepts a Mastercard', async () => {
    const onSubmit = await renderForm();

    await fireEvent.changeText(
      screen.getByTestId('card-number'),
      '5555555555554444',
    );
    await fireEvent.changeText(
      screen.getByTestId('card-holder'),
      'ADA LOVELACE',
    );
    await fireEvent.changeText(screen.getByTestId('card-expiry'), '0830');
    await fireEvent.changeText(screen.getByTestId('card-cvv'), '123');
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(onSubmit).toHaveBeenCalled();
  });

  it('caps the security code at three digits', async () => {
    await renderForm();

    await fireEvent.changeText(screen.getByTestId('card-cvv'), '12345');

    expect(screen.getByTestId('card-cvv').props.value).toBe('123');
  });
});
