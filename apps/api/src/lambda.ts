import serverlessExpress from '@codegenie/serverless-express';
import type { Handler } from 'aws-lambda';
import type { Express } from 'express';
import { createApp } from './bootstrap';

/**
 * Entry point for AWS Lambda behind a Function URL.
 *
 * The Nest app is built once per execution environment and cached across
 * invocations, so only a cold start pays for it.
 */
let cachedHandler: Handler | undefined;

async function buildHandler(): Promise<Handler> {
  const app = await createApp();
  await app.init();

  const expressApp = app.getHttpAdapter().getInstance() as Express;
  return serverlessExpress({ app: expressApp }) as Handler;
}

export const handler: Handler = async (event, context, callback) => {
  cachedHandler ??= await buildHandler();
  return cachedHandler(event, context, callback);
};
