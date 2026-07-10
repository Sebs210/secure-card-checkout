import { z } from 'zod';

/**
 * The process refuses to boot on a bad environment.
 *
 * A missing integrity secret would otherwise surface as every single charge
 * being rejected by the gateway, hours later and far from the cause.
 */
export const environmentSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  /** Base URL of the payment provider's sandbox, e.g. https://…/v1 */
  PAYMENT_API_URL: z.url(),
  /** Safe to hand to the mobile app; only authorises card tokenization. */
  PAYMENT_PUBLIC_KEY: z.string().min(1),
  /** Server-only. Authorises charging. */
  PAYMENT_PRIVATE_KEY: z.string().min(1),
  /** Server-only. Signs the amount and reference of every charge. */
  PAYMENT_INTEGRITY_SECRET: z.string().min(1),
  /** Server-only. Verifies inbound webhook checksums. */
  PAYMENT_EVENTS_SECRET: z.string().min(1),

  GATEWAY_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

  /** Comma-separated list, or `*` in development. */
  CORS_ORIGINS: z.string().default('*'),
});

export type Environment = z.infer<typeof environmentSchema>;

export function loadEnvironment(source: NodeJS.ProcessEnv): Environment {
  const result = environmentSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map(
        (issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`,
      )
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}
