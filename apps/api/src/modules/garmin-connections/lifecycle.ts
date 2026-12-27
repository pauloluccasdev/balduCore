import { projectConnection } from '../monitoring/projection.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';
import { visibleRelationship } from './eligibility.js';
import { digest } from '../auth/security.js';
export type Scope = { coachId: string; athleteId: string };
export async function lockRelationship(
  tx: Prisma.TransactionClient,
  scope: Scope,
) {
  const rows = await tx.$queryRaw<
    { status: string }[]
  >`SELECT "status" FROM "CoachAthleteRelationship" WHERE "coachId" = ${scope.coachId} AND "athleteId" = ${scope.athleteId} FOR UPDATE`;
  if (!rows.length) throw new NotFoundException('Aluno não encontrado.');
  return rows[0].status;
}
export async function eligible(tx: Prisma.TransactionClient, scope: Scope) {
  return (
    (await tx.coachAthleteRelationship.count({
      where: {
        ...visibleRelationship,
        coachId: scope.coachId,
        athleteId: scope.athleteId,
      },
    })) > 0
  );
}
export async function requireEligible(
  tx: Prisma.TransactionClient,
  scope: Scope,
) {
  if (!(await eligible(tx, scope)))
    throw new ConflictException(
      'É necessário vínculo ativo com aceites demonstrativos válidos.',
    );
}
// O chamador mantém o lock do relacionamento; persistência e enfileiramento na mesma transação.
export async function disconnectInTransaction(
  tx: Prisma.TransactionClient,
  scope: Scope,
  namespace: string,
  queue?: IntegrationQueue,
  externallyRevoked = false,
) {
  scope = { coachId: scope.coachId, athleteId: scope.athleteId };
  const connection = await tx.garminConnection.findUnique({
    where: { coachId_athleteId: scope },
  });
  if (!connection || connection.status === 'disconnected') return;
  await tx.garminAuthorizationAttempt.updateMany({
    where: { connectionId: connection.id, consumedAt: null },
    data: { consumedAt: new Date(), outcome: 'revoked' },
  });
  await tx.integrationEvent.updateMany({
    where: {
      connectionId: connection.id,
      kind: {
        in: [
          'activity',
          'personal_sync',
          'business_activity',
          'business_file',
          'business_daily',
          'business_sleep',
        ],
      },
      status: { in: ['queued', 'processing', 'retry'] },
    },
    data: {
      status: 'cancelled',
      runToken: null,
      leaseUntil: null,
      errorCode: 'connection_revoked',
      encryptedPayload: null,
    },
  });
  const pending = Boolean(
    connection.encryptedCredentials &&
    !externallyRevoked &&
    connection.provider === 'garmin_mock',
  );
  await tx.garminConnection.update({
    where: { id: connection.id },
    data: {
      status: 'disconnected',
      generation: { increment: 1 },
      encryptedCredentials: null,
      externalAccountHash: null,
      tokenExpiresAt: null,
      refreshLease: null,
      refreshLeaseUntil: null,
      revocationStatus: pending ? 'pending' : 'completed',
      lastError: null,
    },
  });
  if (connection.provider === 'garmin_personal')
    await tx.personalDataAccess.updateMany({
      where: { ...scope, withdrawnAt: null },
      data: { withdrawnAt: new Date() },
    });
  await projectConnection(tx, connection.id);
  if (pending) {
    const event = await tx.integrationEvent.create({
      data: {
        ...scope,
        connectionId: connection.id,
        generation: connection.generation,
        kind: 'revoke',
        deliveryId: `revoke-${connection.generation}`,
        payloadHash: digest(connection.encryptedCredentials!),
        encryptedPayload: connection.encryptedCredentials,
        namespace,
      },
    });
    if (queue) {
      const jobId = await queue.send(tx, event.id);
      await tx.integrationEvent.update({
        where: { id: event.id },
        data: { jobId },
      });
    }
  }
  await tx.auditLog.create({
    data: {
      coachId: scope.coachId,
      resourceId: connection.id,
      action:
        connection.provider === 'garmin_personal'
          ? 'garmin.personal.disconnected'
          : connection.provider === 'garmin_business'
            ? 'garmin.business.disconnected'
            : externallyRevoked
              ? 'garmin.mock.provider_revoked'
              : 'garmin.mock.disconnected',
    },
  });
}
