/**
 * Injected so tests can assert on exact timestamps instead of tolerating drift.
 */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('Clock');
