import { REQUEST_TIMEOUT_MS } from '../app/config';

/**
 * An error the UI can branch on.
 *
 * `code` is the backend's stable machine-readable identifier (INSUFFICIENT_STOCK,
 * TRANSACTION_NOT_FOUND...). `isNetwork` distinguishes "we never reached the
 * server" from "the server said no", which is the difference between offering a
 * retry and telling the user what they did wrong.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null,
    readonly isNetwork = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static network(message: string): ApiError {
    return new ApiError(message, 0, null, true);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Retried with backoff; only ever safe for idempotent requests. */
  retries?: number;
}

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

const isRetryable = (error: unknown): boolean =>
  error instanceof ApiError && (error.isNetwork || error.status >= 500);

export async function request<T>(
  url: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = REQUEST_TIMEOUT_MS,
    retries = 0,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) {
      // Exponential backoff: 300ms, 600ms, 1200ms...
      await sleep(300 * 2 ** (attempt - 1));
    }
    try {
      return await performRequest<T>(url, method, body, headers, timeoutMs);
    } catch (error) {
      lastError = error;
      if (!isRetryable(error)) {
        throw error;
      }
    }
  }
  throw lastError;
}

async function performRequest<T>(
  url: string,
  method: string,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw ApiError.network(
      aborted ? 'The request timed out' : 'Could not reach the server',
    );
  } finally {
    clearTimeout(timer);
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const details = payload as {
      message?: string | string[];
      code?: string;
    } | null;
    const message = Array.isArray(details?.message)
      ? details.message[0]
      : details?.message ?? `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, details?.code ?? null);
  }

  return payload as T;
}
