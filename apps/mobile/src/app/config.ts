import { Platform } from 'react-native';

/**
 * The deployed backend. Replaced at release time by scripts/set-api-url.mjs, so
 * the APK in artifacts/ points at the cloud API rather than at a laptop.
 */
export const PRODUCTION_API_URL = 'https://icd2dubh55.execute-api.us-east-1.amazonaws.com';

/**
 * On the Android emulator `localhost` is the emulated device itself; the host
 * machine is reachable at 10.0.2.2. The iOS simulator shares the host's
 * loopback, so localhost is correct there.
 */
const DEVELOPMENT_API_URL = Platform.select({
  android: 'http://10.0.2.2:3000',
  ios: 'http://localhost:3000',
  default: 'http://localhost:3000',
});

export const API_BASE_URL = __DEV__ ? DEVELOPMENT_API_URL : PRODUCTION_API_URL;

/** How long the app waits for our backend before giving up on a request. */
export const REQUEST_TIMEOUT_MS = 15_000;

/** Polling cadence while a payment sits in PENDING. */
export const PAYMENT_POLL_INTERVAL_MS = 2_000;

/** After this, the app stops polling and tells the user to check back later. */
export const PAYMENT_POLL_TIMEOUT_MS = 90_000;
