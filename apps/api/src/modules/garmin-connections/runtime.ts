import { PersonalGarminService } from './personal.service.js';
import { GarminPersonalProvider } from './personal-provider.js';
import type { Logger } from 'pino';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import { IntegrationQueue } from '../activity-processing/queue.js';
import { ActivityProcessingWorker } from '../activity-processing/worker.js';
import { GarminService } from './garmin.service.js';
import { GarminMockProvider } from './provider.js';
export async function createGarminRuntime(
  client: PrismaClient,
  config: Config,
  logger: Logger,
  personalProvider?: GarminPersonalProvider,
) {
  const queue =
    config.GARMIN_BUSINESS_CLIENT_ID ||
    config.GARMIN_PROVIDER !== 'disabled' ||
    config.AUTH_MODE === 'demo' ||
    (config.NODE_ENV === 'development' && config.AUTH_MODE === 'local')
      ? new IntegrationQueue(config, logger)
      : undefined;
  try {
    await queue?.start();
  } catch {
    await queue?.stop().catch(() => {});
    throw new Error('Garmin queue unavailable');
  }
  const service = new GarminService(
    client,
    config,
    config.GARMIN_PROVIDER === 'mock'
      ? new GarminMockProvider(config.GARMIN_MOCK_SIGNING_KEY)
      : undefined,
    queue,
    new PersonalGarminService(
      client,
      config,
      personalProvider ?? new GarminPersonalProvider(),
      queue,
    ),
  );
  const worker = queue
    ? new ActivityProcessingWorker(service, logger)
    : undefined;
  let closed = false;
  return {
    service,
    worker,
    async close() {
      if (closed) return;
      closed = true;
      try {
        await worker?.stop();
      } finally {
        await queue?.stop();
      }
    },
  };
}
