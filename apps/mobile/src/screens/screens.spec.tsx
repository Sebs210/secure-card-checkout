import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import * as api from '../data/checkout-api';
import { ProductCard } from '../features/products/ProductCard';
import { aPayment, aProduct, aQuote, renderWithStore } from '../test-utils';
import { CartScreen } from './CartScreen';
import { CheckoutScreen } from './CheckoutScreen';
import { PaymentResultScreen } from './PaymentResultScreen';
import { ProductsScreen } from './ProductsScreen';
import { SplashScreen } from './SplashScreen';

jest.mock('../data/checkout-api');
const mocked = api as jest.Mocked<typeof api>;

const keyboard = aProduct();
const monitor = aProduct({
  id: 'prod_monitor',
  sku: 'MON-004',
  name: '27" 4K Monitor',
  imageUrl: 'monitor',
  priceInCents: 189_990_000,
  availableStock: 2,
});
const soldOut = aProduct({
  id: 'prod_dock',
  sku: 'DCK-006',
  name: 'USB-C Docking Station',
  imageUrl: 'dock',
  availableStock: 0,
  isSoldOut: true,
});

const readyProducts = (items = [keyboard, monitor, soldOut]) => ({
  products: { items, status: 'ready' as const, error: null },
});

describe('SplashScreen', () => {
  it('shows the brand and finishes on its own', async () => {
    const onFinish = jest.fn();
    await render(<SplashScreen onFinish={onFinish} holdMs={1} />);

    expect(screen.getByTestId('splash-screen')).toBeTruthy();
    expect(screen.getByText('Secure Card Checkout')).toBeTruthy();

    await act(async () => {
      await new Promise<void>(resolve => {
        setTimeout(resolve, 800);
      });
    });
    expect(onFinish).toHaveBeenCalled();
  });
});

describe('ProductCard', () => {
  it('shows the name and the formatted price', async () => {
    await render(
      <ProductCard product={keyboard} quantityInCart={0} onAdd={jest.fn()} />,
    );

    expect(screen.getByText('Mechanical Keyboard')).toBeTruthy();
    expect(screen.getByText('$ 429.900')).toBeTruthy();
  });

  it('adds to the cart', async () => {
    const onAdd = jest.fn();
    await render(
      <ProductCard product={keyboard} quantityInCart={0} onAdd={onAdd} />,
    );

    await fireEvent.press(screen.getByTestId('add-prod_keyboard'));

    expect(onAdd).toHaveBeenCalled();
  });

  // Tapping the card used to navigate to the cart, so tapping a product you had
  // not added yet landed you on "Your cart is empty". Found by driving the app
  // on a device, not by any test.
  it('adds the product when the card body is tapped, not just the button', async () => {
    const onAdd = jest.fn();
    await render(
      <ProductCard product={keyboard} quantityInCart={0} onAdd={onAdd} />,
    );

    await fireEvent.press(screen.getByTestId('product-prod_keyboard'));

    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('does nothing when a sold-out card is tapped', async () => {
    const onAdd = jest.fn();
    await render(
      <ProductCard product={soldOut} quantityInCart={0} onAdd={onAdd} />,
    );

    await fireEvent.press(screen.getByTestId('product-prod_dock'));

    expect(onAdd).not.toHaveBeenCalled();
  });

  it('shows the quantity already in the cart instead of a plus', async () => {
    await render(
      <ProductCard product={keyboard} quantityInCart={3} onAdd={jest.fn()} />,
    );
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('badges a sold-out product and offers no add button', async () => {
    await render(
      <ProductCard product={soldOut} quantityInCart={0} onAdd={jest.fn()} />,
    );

    expect(screen.getByTestId('sold-out-prod_dock')).toBeTruthy();
    expect(screen.queryByTestId('add-prod_dock')).toBeNull();
  });

  it('warns when stock is running low', async () => {
    await render(
      <ProductCard product={monitor} quantityInCart={0} onAdd={jest.fn()} />,
    );
    expect(screen.getByText('Only 2 left')).toBeTruthy();
  });

  it('will not let the cart exceed the available stock', async () => {
    const onAdd = jest.fn();
    await render(
      <ProductCard product={monitor} quantityInCart={2} onAdd={onAdd} />,
    );

    await fireEvent.press(screen.getByTestId('add-prod_monitor'));

    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe('ProductsScreen', () => {
  beforeEach(() => {
    mocked.fetchProducts.mockResolvedValue([keyboard, monitor, soldOut]);
  });

  it('renders the catalog', async () => {
    await renderWithStore(
      <ProductsScreen onOpenCart={jest.fn()} />,
      readyProducts(),
    );

    expect(screen.getByText('Mechanical Keyboard')).toBeTruthy();
    expect(screen.getByText('27" 4K Monitor')).toBeTruthy();
  });

  it('shows a spinner on the very first load', async () => {
    await renderWithStore(<ProductsScreen onOpenCart={jest.fn()} />, {
      products: { items: [], status: 'loading', error: null },
    });

    expect(screen.getByTestId('products-loading')).toBeTruthy();
  });

  it('invites a retry when the catalog could not be loaded', async () => {
    await renderWithStore(<ProductsScreen onOpenCart={jest.fn()} />, {
      products: { items: [], status: 'failed', error: 'offline' },
    });

    expect(screen.getByText(/Pull down to try again/)).toBeTruthy();
  });

  it('hides the cart bar while the cart is empty', async () => {
    await renderWithStore(
      <ProductsScreen onOpenCart={jest.fn()} />,
      readyProducts(),
    );
    expect(screen.queryByTestId('cart-bar')).toBeNull();
  });

  it('reveals the cart bar with a running total once something is added', async () => {
    const { store } = await renderWithStore(
      <ProductsScreen onOpenCart={jest.fn()} />,
      readyProducts(),
    );

    await fireEvent.press(screen.getByTestId('add-prod_keyboard'));

    expect(store.getState().cart.lines).toEqual([
      { productId: 'prod_keyboard', quantity: 1 },
    ]);
    expect(screen.getByTestId('cart-bar')).toBeTruthy();
    expect(screen.getByText('1 item')).toBeTruthy();
  });

  it('opens the cart', async () => {
    const onOpenCart = jest.fn();
    await renderWithStore(<ProductsScreen onOpenCart={onOpenCart} />, {
      ...readyProducts(),
      cart: { lines: [{ productId: 'prod_keyboard', quantity: 1 }] },
    });

    await fireEvent.press(screen.getByTestId('go-to-cart'));

    expect(onOpenCart).toHaveBeenCalled();
  });
});

describe('CartScreen', () => {
  const withCart = (quantity = 2) => ({
    ...readyProducts(),
    cart: { lines: [{ productId: 'prod_keyboard', quantity }] },
  });

  it('invites the user to shop when the cart is empty', async () => {
    const onContinueShopping = jest.fn();
    await renderWithStore(
      <CartScreen
        onCheckout={jest.fn()}
        onContinueShopping={onContinueShopping}
      />,
      readyProducts(),
    );

    expect(screen.getByTestId('cart-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('browse-store'));
    expect(onContinueShopping).toHaveBeenCalled();
  });

  it('lists each line with its quantity and total', async () => {
    await renderWithStore(
      <CartScreen onCheckout={jest.fn()} onContinueShopping={jest.fn()} />,
      withCart(2),
    );

    expect(screen.getByTestId('quantity-prod_keyboard')).toHaveTextContent('2');
    expect(screen.getByTestId('cart-subtotal')).toHaveTextContent('$ 859.800');
  });

  it('increments and decrements a line', async () => {
    const { store } = await renderWithStore(
      <CartScreen onCheckout={jest.fn()} onContinueShopping={jest.fn()} />,
      withCart(2),
    );

    await fireEvent.press(screen.getByTestId('increment-prod_keyboard'));
    expect(store.getState().cart.lines[0].quantity).toBe(3);

    await fireEvent.press(screen.getByTestId('decrement-prod_keyboard'));
    expect(store.getState().cart.lines[0].quantity).toBe(2);
  });

  it('removes a whole line', async () => {
    const { store } = await renderWithStore(
      <CartScreen onCheckout={jest.fn()} onContinueShopping={jest.fn()} />,
      withCart(2),
    );

    await fireEvent.press(screen.getByTestId('remove-prod_keyboard'));

    expect(store.getState().cart.lines).toEqual([]);
  });

  it('cannot increment past the available stock', async () => {
    const { store } = await renderWithStore(
      <CartScreen onCheckout={jest.fn()} onContinueShopping={jest.fn()} />,
      {
        ...readyProducts(),
        cart: { lines: [{ productId: 'prod_monitor', quantity: 2 }] },
      },
    );

    await fireEvent.press(screen.getByTestId('increment-prod_monitor'));

    expect(store.getState().cart.lines[0].quantity).toBe(2);
  });

  it('continues to checkout', async () => {
    const onCheckout = jest.fn();
    await renderWithStore(
      <CartScreen onCheckout={onCheckout} onContinueShopping={jest.fn()} />,
      withCart(),
    );

    await fireEvent.press(screen.getByTestId('continue-to-checkout'));

    expect(onCheckout).toHaveBeenCalled();
  });
});

describe('CheckoutScreen', () => {
  beforeEach(() => {
    mocked.fetchCheckoutSession.mockResolvedValue({
      tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
      publicKey: 'pub_test',
      acceptanceToken: 'acceptance',
      termsPermalink: 'https://terms',
      personalDataAuthToken: 'personal',
      personalDataPermalink: 'https://personal',
    });
    mocked.quoteCart.mockResolvedValue(aQuote());
  });

  const withCart = {
    ...readyProducts(),
    cart: { lines: [{ productId: 'prod_keyboard', quantity: 1 }] },
  };

  const fillDetails = async () => {
    await fireEvent.changeText(
      screen.getByTestId('customer-email'),
      'buyer@example.com',
    );
    await fireEvent.changeText(
      screen.getByTestId('customer-name'),
      'Ada Lovelace',
    );
    await fireEvent.changeText(
      screen.getByTestId('customer-phone'),
      '3001234567',
    );
    await fireEvent.changeText(
      screen.getByTestId('customer-legal-id'),
      '1020304050',
    );
    await fireEvent.changeText(
      screen.getByTestId('address-line'),
      'Cra 7 # 71-21',
    );
    await fireEvent.changeText(screen.getByTestId('address-city'), 'Bogota');
    await fireEvent.changeText(
      screen.getByTestId('address-region'),
      'Cundinamarca',
    );
    await fireEvent.changeText(
      screen.getByTestId('address-postal-code'),
      '110231',
    );
  };

  it('asks for contact and delivery before the card', async () => {
    await renderWithStore(<CheckoutScreen />, withCart);

    expect(screen.getByTestId('customer-email')).toBeTruthy();
    expect(screen.getByTestId('address-line')).toBeTruthy();
    expect(screen.queryByTestId('card-backdrop')).toBeNull();
  });

  it('fetches the checkout session and a quote on mount', async () => {
    await renderWithStore(<CheckoutScreen />, withCart);

    expect(mocked.fetchCheckoutSession).toHaveBeenCalled();
    expect(mocked.quoteCart).toHaveBeenCalledWith([
      { productId: 'prod_keyboard', quantity: 1 },
    ]);
  });

  it('refuses to open the card form until the details are valid', async () => {
    await renderWithStore(<CheckoutScreen />, withCart);

    await fireEvent.press(screen.getByTestId('pay-with-credit-card'));

    expect(screen.queryByTestId('card-backdrop')).toBeNull();
    expect(screen.getByText('Enter a valid email')).toBeTruthy();
  });

  it('opens the card backdrop once the details are complete', async () => {
    const { store } = await renderWithStore(<CheckoutScreen />, withCart);

    await fillDetails();
    await fireEvent.press(screen.getByTestId('pay-with-credit-card'));

    expect(screen.getByTestId('card-backdrop')).toBeTruthy();
    expect(store.getState().checkout.step).toBe('CARD');
    expect(store.getState().checkout.idempotencyKey).not.toBeNull();
  });

  // The full step 4 → 5 → 6 walk of the flow the test asks for.
  it('walks from the card form to the payment summary', async () => {
    const { store } = await renderWithStore(<CheckoutScreen />, withCart);

    await fillDetails();
    await fireEvent.press(screen.getByTestId('pay-with-credit-card'));

    await fireEvent.changeText(
      screen.getByTestId('card-number'),
      '4242424242424242',
    );
    await fireEvent.changeText(
      screen.getByTestId('card-holder'),
      'ADA LOVELACE',
    );
    await fireEvent.changeText(screen.getByTestId('card-expiry'), '1230');
    await fireEvent.changeText(screen.getByTestId('card-cvv'), '123');
    await fireEvent.press(screen.getByTestId('review-payment'));

    expect(store.getState().checkout.step).toBe('SUMMARY');
    expect(screen.getByTestId('summary-backdrop')).toBeTruthy();
    expect(screen.getByTestId('summary-total')).toHaveTextContent('$ 439.400');
  });

  it('promises the user their card never reaches our servers', async () => {
    await renderWithStore(<CheckoutScreen />, withCart);
    expect(screen.getByText(/never store them/i)).toBeTruthy();
  });
});

describe('PaymentResultScreen', () => {
  it('celebrates an approved payment and shows the receipt', async () => {
    await renderWithStore(<PaymentResultScreen onBackToStore={jest.fn()} />, {
      checkout: { payment: aPayment(), step: 'RESULT' },
    } as never);

    expect(screen.getByTestId('result-approved')).toBeTruthy();
    expect(screen.getByText('Payment approved')).toBeTruthy();
    expect(screen.getByTestId('result-reference')).toHaveTextContent(
      'SCC-REF-1',
    );
    expect(screen.getByTestId('result-amount')).toHaveTextContent('$ 431.400');
    expect(screen.getByTestId('result-card')).toHaveTextContent(
      'VISA •••• 4242',
    );
  });

  it('reassures the user that a declined payment took no money', async () => {
    await renderWithStore(<PaymentResultScreen onBackToStore={jest.fn()} />, {
      checkout: {
        payment: aPayment({
          status: 'DECLINED',
          statusMessage: 'Insufficient funds',
        }),
      },
    } as never);

    expect(screen.getByText('Payment declined')).toBeTruthy();
    expect(screen.getByText(/No money was taken/)).toBeTruthy();
    expect(screen.getByTestId('result-status-message')).toHaveTextContent(
      'Insufficient funds',
    );
  });

  it.each(['ERROR', 'VOIDED'] as const)(
    'renders the %s outcome',
    async status => {
      await renderWithStore(<PaymentResultScreen onBackToStore={jest.fn()} />, {
        checkout: { payment: aPayment({ status }) },
      } as never);

      expect(screen.getByTestId(`result-${status.toLowerCase()}`)).toBeTruthy();
    },
  );

  it('keeps the user informed while the payment is still pending', async () => {
    await renderWithStore(<PaymentResultScreen onBackToStore={jest.fn()} />, {
      checkout: { payment: aPayment({ status: 'PENDING' }), polling: true },
    } as never);

    expect(screen.getByTestId('result-spinner')).toBeTruthy();
    expect(screen.getByText(/You can safely leave this screen/)).toBeTruthy();
  });

  it('returns to the store', async () => {
    const onBackToStore = jest.fn();
    await renderWithStore(
      <PaymentResultScreen onBackToStore={onBackToStore} />,
      {
        checkout: { payment: aPayment() },
      } as never,
    );

    await fireEvent.press(screen.getByTestId('back-to-store'));

    expect(onBackToStore).toHaveBeenCalled();
  });

  it('copes with having no payment to show', async () => {
    await renderWithStore(
      <PaymentResultScreen onBackToStore={jest.fn()} />,
      {},
    );

    expect(screen.getByTestId('result-empty')).toBeTruthy();
  });
});
