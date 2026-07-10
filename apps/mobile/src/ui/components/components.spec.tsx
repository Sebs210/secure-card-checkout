import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import { CardBrand } from '../../domain/card';
import { Button } from './Button';
import { CardBrandLogo } from './CardBrandLogo';
import { ErrorBoundary } from './ErrorBoundary';
import { ProductArtwork } from './ProductArtwork';
import { TextField } from './TextField';
import { Toast } from './Toast';

describe('Button', () => {
  it('calls onPress when tapped', async () => {
    const onPress = jest.fn();
    await render(<Button label="Pay" onPress={onPress} testID="pay" />);

    await fireEvent.press(screen.getByTestId('pay'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does nothing when disabled', async () => {
    const onPress = jest.fn();
    await render(
      <Button label="Pay" onPress={onPress} disabled testID="pay" />,
    );

    await fireEvent.press(screen.getByTestId('pay'));

    expect(onPress).not.toHaveBeenCalled();
  });

  // A second tap on a submitting pay button is exactly how a double charge starts.
  it('does nothing while loading', async () => {
    const onPress = jest.fn();
    await render(<Button label="Pay" onPress={onPress} loading testID="pay" />);

    await fireEvent.press(screen.getByTestId('pay'));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('swaps the label for a spinner while loading', async () => {
    await render(
      <Button label="Pay" onPress={jest.fn()} loading testID="pay" />,
    );

    expect(screen.getByTestId('pay-spinner')).toBeTruthy();
    expect(screen.queryByText('Pay')).toBeNull();
  });

  it('exposes its busy and disabled state to assistive tech', async () => {
    await render(
      <Button label="Pay" onPress={jest.fn()} loading testID="pay" />,
    );

    expect(screen.getByTestId('pay').props.accessibilityState).toMatchObject({
      disabled: true,
      busy: true,
    });
  });

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)(
    'renders the %s variant',
    async variant => {
      await render(
        <Button label="Go" onPress={jest.fn()} variant={variant} testID="b" />,
      );
      expect(screen.getByText('Go')).toBeTruthy();
    },
  );
});

describe('CardBrandLogo', () => {
  it('draws the Visa wordmark', async () => {
    await render(<CardBrandLogo brand={CardBrand.VISA} />);
    expect(screen.getByTestId('card-brand-logo-visa')).toBeTruthy();
    expect(screen.getByText('VISA')).toBeTruthy();
  });

  it('draws the Mastercard discs', async () => {
    await render(<CardBrandLogo brand={CardBrand.MASTERCARD} />);
    expect(screen.getByTestId('card-brand-logo-mastercard')).toBeTruthy();
  });

  it('renders an empty frame for an unknown brand, so the layout never jumps', async () => {
    await render(<CardBrandLogo brand={CardBrand.UNKNOWN} />);
    expect(screen.getByTestId('card-brand-logo-empty')).toBeTruthy();
  });
});

describe('ProductArtwork', () => {
  it.each(['keyboard', 'headphones', 'mouse', 'monitor', 'webcam', 'dock'])(
    'draws the %s illustration',
    async artwork => {
      await render(<ProductArtwork artwork={artwork} />);
      expect(screen.getByTestId(`product-artwork-${artwork}`)).toBeTruthy();
    },
  );

  it('falls back to a neutral shape for an unknown key', async () => {
    await render(<ProductArtwork artwork="spaceship" />);
    expect(screen.getByTestId('product-artwork-spaceship')).toBeTruthy();
  });

  it('describes itself to a screen reader', async () => {
    await render(<ProductArtwork artwork="keyboard" />);
    expect(screen.getByLabelText('keyboard illustration')).toBeTruthy();
  });
});

describe('TextField', () => {
  it('reports what the user types', async () => {
    const onChangeText = jest.fn();
    await render(
      <TextField
        label="Card"
        value=""
        onChangeText={onChangeText}
        testID="card"
      />,
    );

    await fireEvent.changeText(screen.getByTestId('card'), '4242');

    expect(onChangeText).toHaveBeenCalledWith('4242');
  });

  it('shows an error and hands it to assistive tech as a hint', async () => {
    await render(
      <TextField
        label="Card"
        value=""
        onChangeText={jest.fn()}
        error="This card number is not valid"
        testID="card"
      />,
    );

    expect(screen.getByText('This card number is not valid')).toBeTruthy();
    expect(screen.getByTestId('card').props.accessibilityHint).toBe(
      'This card number is not valid',
    );
  });

  // The error slot is always mounted, so a field never jumps when it errors.
  it('reserves the error slot when there is no error', async () => {
    await render(
      <TextField
        label="Card"
        value=""
        onChangeText={jest.fn()}
        testID="card"
      />,
    );

    expect(screen.getByTestId('card-error')).toBeTruthy();
  });

  it('never offers the card number to the OS autofill store', async () => {
    await render(
      <TextField
        label="Card"
        value=""
        onChangeText={jest.fn()}
        testID="card"
      />,
    );

    expect(screen.getByTestId('card').props.importantForAutofill).toBe('no');
  });

  it('renders an adornment such as the brand logo', async () => {
    await render(
      <TextField
        label="Card"
        value=""
        onChangeText={jest.fn()}
        testID="card"
        adornment={<CardBrandLogo brand={CardBrand.VISA} />}
      />,
    );

    expect(screen.getByTestId('card-brand-logo-visa')).toBeTruthy();
  });
});

describe('Toast', () => {
  it('renders nothing without a message', async () => {
    await render(<Toast message={null} onDismiss={jest.fn()} />);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('shows the message', async () => {
    await render(<Toast message="Payment declined" onDismiss={jest.fn()} />);
    expect(screen.getByText('Payment declined')).toBeTruthy();
  });

  it('announces itself as an assertive live region', async () => {
    await render(<Toast message="Payment declined" onDismiss={jest.fn()} />);
    expect(screen.getByTestId('toast').props.accessibilityLiveRegion).toBe(
      'assertive',
    );
  });

  it('dismisses when tapped', async () => {
    const onDismiss = jest.fn();
    await render(<Toast message="Payment declined" onDismiss={onDismiss} />);

    await fireEvent.press(screen.getByTestId('toast-dismiss'));
    await act(async () => {
      await new Promise<void>(resolve => {
        setTimeout(resolve, 250);
      });
    });

    expect(onDismiss).toHaveBeenCalled();
  });

  it('dismisses itself after its duration elapses', async () => {
    const onDismiss = jest.fn();
    await render(
      <Toast
        message="Payment declined"
        onDismiss={onDismiss}
        durationMs={10}
      />,
    );

    await act(async () => {
      await new Promise<void>(resolve => {
        setTimeout(resolve, 300);
      });
    });

    expect(onDismiss).toHaveBeenCalled();
  });

  it('renders the success variant', async () => {
    await render(
      <Toast message="All good" onDismiss={jest.fn()} variant="success" />,
    );
    expect(screen.getByText('All good')).toBeTruthy();
  });
});

describe('ErrorBoundary', () => {
  const Boom = (): React.ReactElement => {
    throw new Error('render exploded');
  };

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders its children when nothing is wrong', async () => {
    await render(
      <ErrorBoundary>
        <Text>All good</Text>
      </ErrorBoundary>,
    );
    expect(screen.getByText('All good')).toBeTruthy();
  });

  // "Crashes are not allowed": a render error becomes a recoverable screen.
  it('catches a render error instead of taking the app down', async () => {
    await render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('error-boundary')).toBeTruthy();
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it('reassures the user that their payment is safe', async () => {
    await render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/was not affected/i)).toBeTruthy();
  });

  it('recovers when the user asks it to', async () => {
    const onReset = jest.fn();
    await render(
      <ErrorBoundary onReset={onReset}>
        <Boom />
      </ErrorBoundary>,
    );

    await fireEvent.press(screen.getByTestId('error-reset'));

    expect(onReset).toHaveBeenCalled();
  });
});
