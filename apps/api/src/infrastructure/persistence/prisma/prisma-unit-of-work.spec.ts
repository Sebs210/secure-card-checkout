import { Logger } from '@nestjs/common';
import { PrismaUnitOfWork } from './prisma-unit-of-work';

// PrismaService is deliberately not imported: pulling it in would load the
// generated client, and the unit under test only ever calls $transaction.
type PrismaServiceStub = ConstructorParameters<typeof PrismaUnitOfWork>[0];

const serializationFailure = () =>
  Object.assign(new Error('write conflict'), { code: 'P2034' });

describe('PrismaUnitOfWork', () => {
  let transactionSpy: jest.Mock;
  let unitOfWork: PrismaUnitOfWork;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    transactionSpy = jest.fn();
    unitOfWork = new PrismaUnitOfWork({
      $transaction: transactionSpy,
    } as unknown as PrismaServiceStub);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('runs the work inside a transaction and returns its result', async () => {
    transactionSpy.mockImplementation((work: (tx: unknown) => unknown) =>
      work({}),
    );

    await expect(unitOfWork.run(async () => 'result')).resolves.toBe('result');
  });

  // Serializable is what stops two checkouts from both reserving the last unit.
  it('demands SERIALIZABLE isolation', async () => {
    transactionSpy.mockImplementation((work: (tx: unknown) => unknown) =>
      work({}),
    );

    await unitOfWork.run(async () => undefined);

    expect(transactionSpy).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' }),
    );
  });

  // Prisma waits 2 seconds by default. Neon scales its compute to zero, so the
  // first query after an idle period has to wake it, and 2 seconds is not enough.
  it('waits long enough for a serverless database to wake up', async () => {
    transactionSpy.mockImplementation((work: (tx: unknown) => unknown) =>
      work({}),
    );

    await unitOfWork.run(async () => undefined);

    const options = transactionSpy.mock.calls[0][1] as {
      maxWait: number;
      timeout: number;
    };
    expect(options.maxWait).toBeGreaterThanOrEqual(10_000);
    expect(options.timeout).toBeGreaterThanOrEqual(10_000);
  });

  it('hands the closure a repository context', async () => {
    transactionSpy.mockImplementation((work: (tx: unknown) => unknown) =>
      work({}),
    );

    const repositories = await unitOfWork.run(async (repos) => repos);

    expect(repositories.products).toBeDefined();
    expect(repositories.transactions).toBeDefined();
    expect(repositories.deliveries).toBeDefined();
  });

  // Postgres aborts one of two conflicting serializable transactions. The loser
  // must be retried, not surfaced.
  it('retries a serialization conflict and succeeds on the second attempt', async () => {
    transactionSpy
      .mockRejectedValueOnce(serializationFailure())
      .mockImplementationOnce((work: (tx: unknown) => unknown) => work({}));

    await expect(unitOfWork.run(async () => 'ok')).resolves.toBe('ok');
    expect(transactionSpy).toHaveBeenCalledTimes(2);
  });

  it('gives up after three attempts', async () => {
    transactionSpy.mockRejectedValue(serializationFailure());

    await expect(unitOfWork.run(async () => 'ok')).rejects.toMatchObject({
      code: 'P2034',
    });
    expect(transactionSpy).toHaveBeenCalledTimes(3);
  });

  it('never retries an error that is not a serialization conflict', async () => {
    transactionSpy.mockRejectedValue(new Error('column does not exist'));

    await expect(unitOfWork.run(async () => 'ok')).rejects.toThrow(
      'column does not exist',
    );
    expect(transactionSpy).toHaveBeenCalledTimes(1);
  });

  it('never retries a domain error thrown by the closure', async () => {
    transactionSpy.mockImplementation(
      (work: (tx: unknown) => Promise<unknown>) => work({}),
    );

    await expect(
      unitOfWork.run(async () => {
        throw new Error('insufficient stock');
      }),
    ).rejects.toThrow('insufficient stock');
    expect(transactionSpy).toHaveBeenCalledTimes(1);
  });
});
