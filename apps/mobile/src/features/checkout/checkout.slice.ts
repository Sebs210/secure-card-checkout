import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import {
  PAYMENT_POLL_INTERVAL_MS,
  PAYMENT_POLL_TIMEOUT_MS,
} from '../../app/config';
import { uuidV4 } from '../../app/uuid';
import {
  createPayment,
  fetchCheckoutSession,
  fetchPayment,
  quoteCart,
  tokenizeCard,
} from '../../data/checkout-api';
import type {
  CartQuote,
  CheckoutSession,
  Customer,
  DeliveryAddress,
  Payment,
  TokenizedCard,
} from '../../domain/models';
import { isTerminalPaymentStatus } from '../../domain/models';
import {
  digitsOnly,
  parseExpiry,
  type CardFormValues,
} from '../../domain/card';

export type CheckoutStep =
  | 'CART'
  | 'CARD'
  | 'SUMMARY'
  | 'PROCESSING'
  | 'RESULT';

export interface CheckoutState {
  step: CheckoutStep;
  session: CheckoutSession | null;
  quote: CartQuote | null;
  card: TokenizedCard | null;
  payment: Payment | null;
  /** Reused across retries of the same order, so a retry cannot double-charge. */
  idempotencyKey: string | null;
  submitting: boolean;
  polling: boolean;
  error: string | null;
}

const initialState: CheckoutState = {
  step: 'CART',
  session: null,
  quote: null,
  card: null,
  payment: null,
  idempotencyKey: null,
  submitting: false,
  polling: false,
  error: null,
};

const message = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

export const loadCheckoutSession = createAsyncThunk<
  CheckoutSession,
  void,
  { rejectValue: string }
>('checkout/loadSession', async (_, { rejectWithValue }) => {
  try {
    return await fetchCheckoutSession();
  } catch (error) {
    return rejectWithValue(message(error, 'Could not start the checkout'));
  }
});

export const loadQuote = createAsyncThunk<
  CartQuote,
  Array<{ productId: string; quantity: number }>,
  { rejectValue: string }
>('checkout/loadQuote', async (items, { rejectWithValue }) => {
  try {
    return await quoteCart(items);
  } catch (error) {
    return rejectWithValue(message(error, 'Could not price your cart'));
  }
});

export interface SubmitPaymentArgs {
  cardForm: CardFormValues;
  customer: Customer;
  deliveryAddress: DeliveryAddress;
  items: Array<{ productId: string; quantity: number }>;
}

/**
 * Tokenizes the card against the provider, then asks our backend to charge it.
 *
 * The PAN and CVV live only in the `cardForm` argument and in the form's local
 * state. They are never put into Redux, so they cannot reach the persisted,
 * encrypted-at-rest store either.
 */
export const submitPayment = createAsyncThunk<
  { payment: Payment; card: TokenizedCard },
  SubmitPaymentArgs,
  { state: { checkout: CheckoutState }; rejectValue: string }
>(
  'checkout/submit',
  async (
    { cardForm, customer, deliveryAddress, items },
    { getState, rejectWithValue, dispatch },
  ) => {
    const { session, idempotencyKey } = getState().checkout;
    if (!session) {
      return rejectWithValue('The checkout session expired. Please try again.');
    }
    const expiry = parseExpiry(cardForm.expiry);
    if (!expiry) {
      return rejectWithValue('The expiry date is not valid');
    }

    try {
      const tokenized = await tokenizeCard({
        session,
        number: digitsOnly(cardForm.number),
        cvv: digitsOnly(cardForm.cvv),
        expiryMonth: String(expiry.month).padStart(2, '0'),
        expiryYear: String(expiry.year % 100).padStart(2, '0'),
        holder: cardForm.holder.trim(),
      });

      const card: TokenizedCard = {
        ...tokenized,
        installments: cardForm.installments,
      };

      const payment = await createPayment({
        items,
        customer,
        deliveryAddress,
        card,
        idempotencyKey: idempotencyKey ?? uuidV4(),
      });

      if (!isTerminalPaymentStatus(payment.status)) {
        void dispatch(pollPaymentStatus(payment.id));
      }
      return { payment, card };
    } catch (error) {
      return rejectWithValue(
        message(error, 'The payment could not be processed'),
      );
    }
  },
);

/**
 * Polls until the payment settles.
 *
 * Card authorisation is asynchronous, so the backend answers PENDING first.
 * This also runs on cold start when a persisted payment is still PENDING, which
 * is what lets the app survive being killed mid-payment.
 */
export const pollPaymentStatus = createAsyncThunk<
  Payment,
  string,
  { rejectValue: string }
>('checkout/poll', async (paymentId, { rejectWithValue, signal }) => {
  const deadline = Date.now() + PAYMENT_POLL_TIMEOUT_MS;

  try {
    for (;;) {
      const payment = await fetchPayment(paymentId);
      if (isTerminalPaymentStatus(payment.status)) {
        return payment;
      }
      if (Date.now() >= deadline || signal.aborted) {
        return rejectWithValue(
          'The payment is taking longer than usual. We will keep processing it.',
        );
      }
      await new Promise<void>(resolve => {
        setTimeout(resolve, PAYMENT_POLL_INTERVAL_MS);
      });
    }
  } catch (error) {
    return rejectWithValue(
      message(error, 'Could not check the payment status'),
    );
  }
});

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState,
  reducers: {
    goToStep: (state, action: PayloadAction<CheckoutStep>) => {
      state.step = action.payload;
    },
    /** Called once per order attempt, before the card form opens. */
    beginCheckout: state => {
      state.idempotencyKey = uuidV4();
      state.payment = null;
      state.card = null;
      state.error = null;
      state.step = 'CARD';
    },
    dismissError: state => {
      state.error = null;
    },
    resetCheckout: () => initialState,
  },
  extraReducers: builder => {
    builder
      .addCase(loadCheckoutSession.fulfilled, (state, action) => {
        state.session = action.payload;
      })
      .addCase(loadCheckoutSession.rejected, (state, action) => {
        state.error = action.payload ?? 'Could not start the checkout';
      })

      .addCase(loadQuote.fulfilled, (state, action) => {
        state.quote = action.payload;
      })
      .addCase(loadQuote.rejected, (state, action) => {
        state.error = action.payload ?? 'Could not price your cart';
      })

      .addCase(submitPayment.pending, state => {
        state.submitting = true;
        state.error = null;
        state.step = 'PROCESSING';
      })
      .addCase(submitPayment.fulfilled, (state, action) => {
        state.submitting = false;
        state.payment = action.payload.payment;
        state.card = action.payload.card;
        state.step = isTerminalPaymentStatus(action.payload.payment.status)
          ? 'RESULT'
          : 'PROCESSING';
      })
      .addCase(submitPayment.rejected, (state, action) => {
        state.submitting = false;
        state.error = action.payload ?? 'The payment could not be processed';
        // Back to the summary so the user can fix the card and retry. The
        // idempotency key survives, so a retry of the same order is safe.
        state.step = 'SUMMARY';
      })

      .addCase(pollPaymentStatus.pending, state => {
        state.polling = true;
      })
      .addCase(pollPaymentStatus.fulfilled, (state, action) => {
        state.polling = false;
        state.payment = action.payload;
        state.step = 'RESULT';
      })
      .addCase(pollPaymentStatus.rejected, (state, action) => {
        state.polling = false;
        state.error = action.payload ?? 'Could not check the payment status';
        state.step = 'RESULT';
      });
  },
});

export const { goToStep, beginCheckout, dismissError, resetCheckout } =
  checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
