export interface IdGenerator {
  /** Opaque internal identifier for an aggregate. */
  newId(): string;

  /**
   * The `reference` sent to the gateway. Must be unique per transaction: it is
   * hashed into the integrity signature and is the gateway's idempotency key.
   */
  newReference(): string;
}

export const ID_GENERATOR = Symbol('IdGenerator');
