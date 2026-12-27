import { randomUUID } from 'node:crypto';
import type { JobWithMetadata } from 'pg-boss';
import type { GarminService } from './garmin.service.js';
import type { IntegrationJob } from '../activity-processing/queue.js';
import { ProviderFailure } from './provider.js';
import { eligible, lockRelationship } from './lifecycle.js';
import { digest, encrypt } from '../auth/security.js';
import { summaryData, replaceDetails } from '../activities/activity-data.js';
import { enqueueAnalysis } from '../sports-analysis/processing.js';
import {
  projectConnection,
  projectIntegration,
} from '../monitoring/projection.js';
// Intenções sobrevivem ao esgotamento/perda do job de transporte e ao crash do processo.
export async function recoverPersonalSyncs(service: GarminService) {
  const seeds = await service.db.integrationEvent.findMany({
    where: {
      kind: 'personal_sync',
      namespace: service.config.GARMIN_QUEUE_NAMESPACE,
      status: 'processing',
      attempts: { lt: 5 },
      leaseUntil: { lte: new Date() },
    },
    take: 50,
  });
  for (const seed of seeds)
    await service.db.$transaction(async (tx) => {
      await lockRelationship(tx, seed);
      await tx.integrationEvent.updateMany({
        where: {
          id: seed.id,
          status: 'processing',
          attempts: { lt: 5 },
          leaseUntil: { lte: new Date() },
        },
        data: {
          status: 'queued',
          runToken: null,
          leaseUntil: null,
          jobId: null,
        },
      });
    });
}
export async function processPersonalSync(
  service: GarminService,
  job: JobWithMetadata<IntegrationJob>,
) {
  const { db, config, personal, queue } = service;
  const seed = await db.integrationEvent.findFirst({
    where: {
      id: job.data.eventId,
      kind: 'personal_sync',
      namespace: config.GARMIN_QUEUE_NAMESPACE,
    },
  });
  if (!seed) return;
  const runToken = randomUUID();
  const leaseUntil = new Date(
    new Date(job.startedOn!).getTime() + job.expireInSeconds * 1000,
  );
  const event = await db.$transaction(async (tx) => {
    await lockRelationship(tx, seed);
    const current = await tx.integrationEvent.findUniqueOrThrow({
      where: { id: seed.id },
      include: { connection: true },
    });
    if (!['queued', 'processing', 'retry'].includes(current.status))
      return null;
    if (
      current.status === 'processing' &&
      current.leaseUntil &&
      current.leaseUntil > new Date()
    )
      return null;
    const access = await tx.personalDataAccess.findUnique({
      where: { coachId: seed.coachId },
    });
    if (
      !personal ||
      config.GARMIN_PROVIDER !== 'personal' ||
      config.GARMIN_PERSONAL_OWNER_COACH_ID !== seed.coachId ||
      !access ||
      access.withdrawnAt ||
      current.connection.provider !== 'garmin_personal' ||
      current.connection.status !== 'connected' ||
      current.connection.generation !== current.generation ||
      !(await eligible(tx, seed))
    ) {
      await tx.integrationEvent.update({
        where: { id: seed.id },
        data: {
          status: 'cancelled',
          runToken: null,
          leaseUntil: null,
          errorCode: 'personal_access_ended',
        },
      });
      return null;
    }
    if (access.nextRequestAt && access.nextRequestAt > new Date()) {
      const jobId = await queue!.send(tx, current.id, access.nextRequestAt);
      await tx.integrationEvent.update({
        where: { id: current.id },
        data: { status: 'queued', jobId, runToken: null, leaseUntil: null },
      });
      return null;
    }
    if (current.attempts >= 5) {
      await tx.integrationEvent.update({
        where: { id: seed.id },
        data: {
          status: 'failed',
          errorCode: 'retry_exhausted',
          runToken: null,
          leaseUntil: null,
        },
      });
      await projectIntegration(tx, seed.id);
      return null;
    }
    return tx.integrationEvent.update({
      where: { id: seed.id },
      data: {
        status: 'processing',
        attempts: { increment: 1 },
        runToken,
        leaseUntil,
      },
      include: { connection: true },
    });
  });
  if (!event) return;
  try {
    const credentials = await personal!.credentials(
      event.connection.encryptedCredentials,
    );
    const activities = await personal!.provider.activities(credentials);
    await db.$transaction(
      async (tx) => {
        await lockRelationship(tx, event);
        const current = await tx.integrationEvent.findUniqueOrThrow({
          where: { id: event.id },
          include: { connection: true },
        });
        if (current.status !== 'processing' || current.runToken !== runToken)
          return;
        if (!current.leaseUntil || current.leaseUntil <= new Date())
          throw new ProviderFailure('personal_lease_expired', true);
        if (
          current.connection.status !== 'connected' ||
          current.connection.generation !== event.generation ||
          !(await eligible(tx, event))
        ) {
          await tx.integrationEvent.update({
            where: { id: event.id },
            data: {
              status: 'cancelled',
              runToken: null,
              leaseUntil: null,
              errorCode: 'personal_access_ended',
            },
          });
          return;
        }
        const access = await tx.personalDataAccess.findUniqueOrThrow({
          where: { coachId: event.coachId },
        });
        if (access.credentialFingerprint !== personal!.fingerprint())
          throw new ProviderFailure('personal_key_changed', false);
        const ownerHash = activities.length
          ? digest('personal-owner:' + activities[0].ownerId)
          : null;
        if (
          ownerHash &&
          access.externalOwnerHash &&
          ownerHash !== access.externalOwnerHash
        )
          throw new ProviderFailure('personal_account_changed', false);
        for (const item of activities) {
          const identity = {
            connectionId: event.connectionId,
            generation: 0,
            externalId: item.externalId,
          };
          const existing = await tx.activity.findUnique({
            where: { connectionId_generation_externalId: identity },
          });
          const summaryHash = digest(JSON.stringify(item.data));
          const dataHash = existing?.originalFitHash
            ? digest(summaryHash + existing.originalFitHash)
            : summaryHash;
          if (existing?.dataHash === dataHash) continue;
          const activity = await tx.activity.upsert({
            where: { connectionId_generation_externalId: identity },
            create: {
              coachId: event.coachId,
              athleteId: event.athleteId,
              ...identity,
              ...summaryData(item.data),
              revision: 1,
              source: 'garmin_personal',
              isSynthetic: false,
              dataHash,
            },
            update: {
              ...summaryData(item.data),
              revision: { increment: 1 },
              dataHash,
            },
          });
          if (!existing?.originalFitHash)
            await replaceDetails(tx, activity, item.data);
          await enqueueAnalysis(
            tx,
            activity,
            config.GARMIN_QUEUE_NAMESPACE,
            queue,
          );
        }
        if (leaseUntil <= new Date())
          throw new ProviderFailure('personal_lease_expired', true);
        await tx.personalDataAccess.update({
          where: { coachId: event.coachId },
          data: {
            ...(ownerHash ? { externalOwnerHash: ownerHash } : {}),
            nextRequestAt: new Date(Date.now() + 60000),
          },
        });
        await tx.garminConnection.update({
          where: { id: event.connectionId },
          data: {
            encryptedCredentials: encrypt(
              JSON.stringify(credentials),
              config.GARMIN_TOKEN_KEY,
            ),
            tokenExpiresAt: new Date(credentials.expiresAt),
            lastReceivedAt: new Date(),
            lastSyncedAt: new Date(),
            lastError: null,
          },
        });
        await tx.integrationEvent.update({
          where: { id: event.id },
          data: {
            status: 'processed',
            runToken: null,
            leaseUntil: null,
            errorCode: null,
            processedAt: new Date(),
          },
        });
        await projectIntegration(tx, event.id);
        await projectConnection(tx, event.connectionId);
        await tx.auditLog.create({
          data: {
            coachId: event.coachId,
            action: 'garmin.personal.synced',
            resourceId: event.id,
          },
        });
      },
      { timeout: 15000 },
    );
  } catch (error) {
    const failure =
      error instanceof ProviderFailure
        ? error
        : new ProviderFailure('personal_processing_unavailable', true);
    await db.$transaction(async (tx) => {
      await lockRelationship(tx, event);
      const current = await tx.integrationEvent.findUniqueOrThrow({
        where: { id: event.id },
        include: { connection: true },
      });
      if (current.status !== 'processing' || current.runToken !== runToken)
        return;
      if (
        current.connection.status !== 'connected' ||
        current.connection.generation !== event.generation ||
        !(await eligible(tx, event))
      ) {
        await tx.integrationEvent.update({
          where: { id: event.id },
          data: {
            status: 'cancelled',
            runToken: null,
            leaseUntil: null,
            errorCode: 'personal_access_ended',
          },
        });
        return;
      }
      const delay =
        failure.retryAfterSeconds ?? Math.min(60, 2 ** event.attempts);
      const retry = failure.retryable && event.attempts < 5 && delay <= 86400;
      const nextRequestAt = new Date(
        Date.now() + Math.min(delay, 86400) * 1000,
      );
      await tx.personalDataAccess.update({
        where: { coachId: event.coachId },
        data: { nextRequestAt },
      });
      const jobId = retry
        ? await queue!.send(tx, event.id, nextRequestAt)
        : null;
      await tx.integrationEvent.update({
        where: { id: event.id },
        data: {
          status: retry ? 'retry' : 'failed',
          runToken: null,
          leaseUntil: null,
          errorCode: failure.code,
          jobId,
        },
      });
      const authorization = [
        'personal_authorization_expired',
        'personal_credentials_unreadable',
        'personal_key_changed',
        'personal_account_changed',
      ].includes(failure.code);
      await tx.garminConnection.update({
        where: { id: event.connectionId },
        data: {
          lastError: failure.code,
          ...(authorization
            ? {
                status: 'error',
                encryptedCredentials: null,
                tokenExpiresAt: null,
              }
            : {}),
        },
      });
      await projectIntegration(tx, event.id);
      await projectConnection(tx, event.connectionId);
    });
  }
}
