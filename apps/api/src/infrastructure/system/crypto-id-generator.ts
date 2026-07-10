import { randomUUID } from 'node:crypto';
import { IdGenerator } from '../../application/ports/id-generator.port';

export class CryptoIdGenerator implements IdGenerator {
  newId(): string {
    return randomUUID();
  }

  /**
   * Prefixed so a reference is recognisable in the provider's dashboard, and
   * random so it can never collide — the gateway treats a repeated reference as
   * a duplicate charge and rejects it.
   */
  newReference(): string {
    return `SCC-${randomUUID().toUpperCase()}`;
  }
}
