import { ApiError, request } from './http';

const jsonResponse = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const fetchMock = () => globalThis.fetch as jest.Mock;

describe('request', () => {
  it('parses a successful JSON response', async () => {
    fetchMock().mockResolvedValue(jsonResponse(200, { id: 'txn_1' }));

    await expect(request('https://api.test/payments/txn_1')).resolves.toEqual({
      id: 'txn_1',
    });
  });

  it('sends JSON and the given headers', async () => {
    fetchMock().mockResolvedValue(jsonResponse(201, {}));

    await request('https://api.test/payments', {
      method: 'POST',
      body: { a: 1 },
      headers: { 'Idempotency-Key': 'key-1' },
    });

    const [url, init] = fetchMock().mock.calls[0];
    expect(url).toBe('https://api.test/payments');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      'Idempotency-Key': 'key-1',
    });
  });

  it('omits a body on GET', async () => {
    fetchMock().mockResolvedValue(jsonResponse(200, []));
    await request('https://api.test/products');
    expect(fetchMock().mock.calls[0][1].body).toBeUndefined();
  });

  it('aborts a hung request rather than hanging the UI', async () => {
    fetchMock().mockResolvedValue(jsonResponse(200, {}));
    await request('https://api.test/products');
    expect(fetchMock().mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  describe('errors', () => {
    // The UI branches on `code`, never on the message.
    it('surfaces the backend code and message', async () => {
      fetchMock().mockResolvedValue(
        jsonResponse(409, {
          code: 'INSUFFICIENT_STOCK',
          message: 'Only 1 left',
        }),
      );

      await expect(request('https://api.test/payments')).rejects.toMatchObject({
        status: 409,
        code: 'INSUFFICIENT_STOCK',
        message: 'Only 1 left',
        isNetwork: false,
      });
    });

    it('takes the first message when validation returns an array', async () => {
      fetchMock().mockResolvedValue(
        jsonResponse(400, { message: ['email must be an email', 'and more'] }),
      );

      await expect(request('https://api.test/payments')).rejects.toThrow(
        'email must be an email',
      );
    });

    it('falls back to the status when there is no message', async () => {
      fetchMock().mockResolvedValue(jsonResponse(500, null));

      await expect(
        request('https://api.test/payments', { retries: 0 }),
      ).rejects.toThrow('Request failed with status 500');
    });

    it('marks a transport failure as a network error', async () => {
      fetchMock().mockRejectedValue(new TypeError('Network request failed'));

      await expect(request('https://api.test/products')).rejects.toMatchObject({
        isNetwork: true,
        status: 0,
      });
    });

    it('names a timeout for what it is', async () => {
      const aborted = new Error('Aborted');
      aborted.name = 'AbortError';
      fetchMock().mockRejectedValue(aborted);

      await expect(request('https://api.test/products')).rejects.toThrow(
        'The request timed out',
      );
    });

    it('survives a body that is not JSON', async () => {
      fetchMock().mockResolvedValue({
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      });

      await expect(request('https://api.test/products')).rejects.toBeInstanceOf(
        ApiError,
      );
    });
  });

  describe('retries', () => {
    it('retries a network failure and succeeds', async () => {
      fetchMock()
        .mockRejectedValueOnce(new TypeError('Network request failed'))
        .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

      await expect(
        request('https://api.test/products', { retries: 2 }),
      ).resolves.toEqual({
        ok: true,
      });
      expect(fetchMock()).toHaveBeenCalledTimes(2);
    });

    it('retries a 5xx', async () => {
      fetchMock()
        .mockResolvedValueOnce(jsonResponse(503, {}))
        .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

      await expect(
        request('https://api.test/products', { retries: 1 }),
      ).resolves.toEqual({
        ok: true,
      });
    });

    // Retrying a 4xx just repeats the same rejection, and on POST /payments it
    // could double-charge.
    it('never retries a 4xx', async () => {
      fetchMock().mockResolvedValue(jsonResponse(422, { message: 'nope' }));

      await expect(
        request('https://api.test/payments', { retries: 3 }),
      ).rejects.toThrow('nope');
      expect(fetchMock()).toHaveBeenCalledTimes(1);
    });

    it('gives up after exhausting the retries', async () => {
      fetchMock().mockRejectedValue(new TypeError('Network request failed'));

      await expect(
        request('https://api.test/products', { retries: 2 }),
      ).rejects.toThrow('Could not reach the server');
      expect(fetchMock()).toHaveBeenCalledTimes(3);
    });

    it('does not retry when retries is zero', async () => {
      fetchMock().mockRejectedValue(new TypeError('Network request failed'));

      await expect(request('https://api.test/products')).rejects.toThrow();
      expect(fetchMock()).toHaveBeenCalledTimes(1);
    });
  });
});

describe('ApiError', () => {
  it('builds a network error', () => {
    const error = ApiError.network('offline');
    expect(error.isNetwork).toBe(true);
    expect(error.status).toBe(0);
    expect(error.code).toBeNull();
    expect(error.name).toBe('ApiError');
  });
});
